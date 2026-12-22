import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../../../db/client.js";
import { payments, users } from "../../../db/schema.js";
import { eq } from "drizzle-orm";
import { yookassaService } from "../../lib/yookassa.js";
import { paymentsService } from "./payments.service.js";

const PROMO_CODES: Record<string, { discountPercent: number; tariffIds: string[]; endsAt?: string }> = {
  NEW2027_TRIAL65: { discountPercent: 65, tariffIds: ["pro"] },
};

const BASE_PRICES: Record<string, { monthly: number; yearly: number }> = {
  pro: { monthly: 990, yearly: 9480 },
  business: { monthly: 2490, yearly: 23880 },
};

const TARIFF_PRICES: Record<string, number[]> = {
  pro: [990, 9480, 1, 2],
  business: [2490, 23880, 1, 2],
};

const round2 = (n: number) => Math.round(n * 100) / 100;

const createSchema = z.object({
  tariffId: z.enum(["pro", "business"]),
  amount: z.number().positive(),
  description: z.string().min(1).max(255),
  promoCode: z.string().trim().max(50).optional().nullable(),
});

export async function paymentsRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);

  app.post("/create", async (req, reply) => {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const { tariffId, amount, description } = parsed.data;
    const promoCodeRaw = (parsed.data.promoCode || "").trim().toUpperCase();
    const { sub: userId, orgId } = req.user!;

    let discountPercent = 0;
    let promoCode: string | null = null;
    if (promoCodeRaw) {
      const promo = PROMO_CODES[promoCodeRaw];
      if (!promo) return reply.code(400).send({ error: "Промокод не найден" });
      if (!promo.tariffIds.includes(tariffId)) {
        return reply.code(400).send({ error: "Промокод действует только на тариф Pro" });
      }
      discountPercent = promo.discountPercent;
      promoCode = promoCodeRaw;
    }

    const base = BASE_PRICES[tariffId];
    if (!base) return reply.code(400).send({ error: "Неизвестный тариф" });

    const descLower = description.toLowerCase();
    const descSaysYear = descLower.includes("год") || descLower.includes("year");
    let isYearly = amount > 5000 || descSaysYear;

    if (discountPercent > 0) {
      const monthlyDiscounted = round2(base.monthly * (1 - discountPercent / 100));
      const yearlyDiscounted = round2(base.yearly * (1 - discountPercent / 100));
      const matchesMonthly = Math.abs(amount - monthlyDiscounted) < 0.01;
      const matchesYearly = Math.abs(amount - yearlyDiscounted) < 0.01;
      if (matchesYearly) isYearly = true;
      else if (matchesMonthly) isYearly = false;
      else if (descSaysYear) isYearly = true;
      else return reply.code(400).send({ error: "Неверная сумма с учётом промокода" });
      const expected = isYearly ? yearlyDiscounted : monthlyDiscounted;
      if (Math.abs(amount - expected) >= 0.01) {
        return reply.code(400).send({ error: "Неверная сумма с учётом промокода" });
      }
    } else {
      const allowed = TARIFF_PRICES[tariffId] || [];
      if (!allowed.includes(amount)) {
        return reply.code(400).send({ error: "Неверная сумма для тарифа" });
      }
      isYearly = amount > 5000 || descSaysYear;
    }

    const periodDays = isYearly ? 365 : 30;
    const finalAmount = discountPercent > 0 ? round2(amount) : amount;

    try {
      const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId));
      const email = user?.email || "test@shift-planner.ru";

      const payment = await yookassaService.createPayment({
        amount: finalAmount,
        description,
        returnUrl: (process.env.FRONTEND_URL ?? "http://localhost:5173") + "/payment/success",
        metadata: {
          userId,
          orgId,
          tariffId,
          periodDays: periodDays.toString(),
          isYearly: isYearly.toString(),
          ...(promoCode ? { promoCode, discountPercent: String(discountPercent) } : {}),
        },
        receipt: {
          customer: { email },
          items: [
            {
              description,
              quantity: "1.00",
              amount: { value: finalAmount.toFixed(2), currency: "RUB" },
              vat_code: 1,
              payment_subject: "service",
              payment_mode: "full_payment",
            },
          ],
        },
      });

      await db.insert(payments).values({
        userId,
        yookassaId: payment.id,
        amount: finalAmount.toFixed(2),
        status: payment.status,
        description,
        metadata: {
          tariffId,
          orgId,
          periodDays: periodDays.toString(),
          isYearly: isYearly.toString(),
          ...(promoCode ? { promoCode, discountPercent: String(discountPercent) } : {}),
        },
      });

      return {
        paymentId: payment.id,
        confirmationUrl: payment.confirmation.confirmation_url,
      };
    } catch (e: any) {
      app.log.error(e?.response?.data ?? e);
      return reply.code(500).send({
        error: "Ошибка создания платежа. Проверьте настройки ЮKassa в .env",
        details: e?.response?.data?.description ?? e?.message,
      });
    }
  });

  app.post("/start-trial", async (req, reply) => {
    const { orgId } = req.user!;
    try {
      const { db } = await import("../../../db/client.js");
      const { organizations } = await import("../../../db/schema.js");
      const { eq } = await import("drizzle-orm");

      const [org] = await db
        .select({ trialEndsAt: organizations.trialEndsAt, tariffExpiresAt: organizations.tariffExpiresAt })
        .from(organizations)
        .where(eq(organizations.id, orgId));

      if (!org) {
        return reply.code(404).send({ error: "Организация не найдена" });
      }

      // 🛡️ Триал уже использовался (даже если истёк) — запрещаем повторно
      if (org.trialEndsAt) {
        return reply.code(409).send({
          error: "Пробный период уже был использован",
          code: "TRIAL_ALREADY_USED",
        });
      }

      // 🛡️ У организации когда-либо была платная подписка
      if (org.tariffExpiresAt) {
        return reply.code(409).send({
          error: "Пробный период недоступен после платной подписки",
          code: "TRIAL_NOT_AVAILABLE",
        });
      }

      const trialEndsAt = new Date();
      trialEndsAt.setDate(trialEndsAt.getDate() + 14);

      await db.update(organizations).set({
        trialEndsAt,
        tariffId: "pro",
      }).where(eq(organizations.id, orgId));

      return { success: true, trialEndsAt };
    } catch (e: any) {
      return reply.code(500).send({ error: "Ошибка активации триала" });
    }
  });

  app.get("/current", async (req) => {
    const { orgId } = req.user!;
    return paymentsService.current(orgId);
  });

  app.get("/history", async (req) => {
    const { sub: userId } = req.user!;
    const { eq, desc } = await import("drizzle-orm");
    return db
      .select()
      .from(payments)
      .where(eq(payments.userId, userId))
      .orderBy(desc(payments.createdAt));
  });
}
