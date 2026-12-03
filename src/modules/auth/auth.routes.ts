import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authService } from "./auth.service.js";

const registerSchema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
    password: z.string().min(8),
    orgName: z.string().min(2),
});

const loginSchema = z.object({
    email: z.string().email(),
    password: z.string(),
});

export async function authRoutes(app: FastifyInstance) {
    app.post("/register", async (req, reply) => {
        const parsed = registerSchema.safeParse(req.body);
        if (!parsed.success) {
            return reply.code(400).send({ error: parsed.error.flatten() });
        }

        try {
            const user = await authService.register(parsed.data);
            const token = app.jwt.sign({
                sub: user.id,
                orgId: user.orgId,
                role: user.role,
            });
            return { user, token };
        } catch (e: any) {
            if (e.message === "INVALID_EMAIL") {
                return reply.code(400).send({ error: "Введите реальный email. Временные и несуществующие почты запрещены." });
            }
            if (e.message === "EMAIL_TAKEN") {
                return reply.code(409).send({ error: "Email уже занят" });
            }
            app.log.error(e);
            return reply.code(500).send({ error: "Ошибка регистрации" });
        }
    });

  
  app.post("/guest-seed", async (req, reply) => {
    try {
      const { user } = await authService.guestSeed();
      const token = app.jwt.sign({ sub: user.id, orgId: user.orgId, role: user.role });
      return { user, token };
    } catch (e) {
      app.log.error(e);
      return reply.code(500).send({ error: 'Ошибка создания гостевой сессии' });
    }
  });

  app.post("/quick-register", async (req, reply) => {
        try {
            const { email, name, guestData, mode, year, exportMode, selectedEmpId, source } = req.body;
            if (!email) return reply.code(400).send({ error: "Email обязателен" });

            const user = await authService.quickRegister({ email, name, guestData, mode, year, exportMode, selectedEmpId, source });
            const token = app.jwt.sign({ sub: user.id, orgId: user.orgId, role: user.role });
            
            return { user, token, firstWeekId: (user as any).firstWeekId };
        } catch (e: any) {
            if (e.message === "INVALID_EMAIL") {
                return reply.code(400).send({ error: "Введите реальный email. Временные и несуществующие почты запрещены." });
            }
            if (e.message === "EMAIL_TAKEN") {
                return reply.code(409).send({ error: "Этот email уже зарегистрирован. Войдите в аккаунт." });
            }
            app.log.error(e);
            return reply.code(500).send({ error: "Ошибка регистрации" });
        }
    });

    // ─── Скачивание Excel с калькулятора БЕЗ регистрации ───
    const calcExcelHits = new Map<string, number[]>();
    app.post("/calc-excel", async (req, reply) => {
      try {
        const ip = req.ip || "unknown";
        const now = Date.now();
        const hits = (calcExcelHits.get(ip) || []).filter((t: number) => now - t < 60_000);
        if (hits.length >= 5) {
          return reply.code(429).send({ error: "Слишком много запросов, попробуйте через минуту" });
        }
        hits.push(now);
        calcExcelHits.set(ip, hits);

        const { guestData, mode, year, exportMode, selectedEmpId } = req.body || {};
        const result = await authService.buildCalcExcel(guestData, { mode, year, exportMode, selectedEmpId });
        
        const filename = result.filename || "Расписание смен.xlsx";
        const isZip = filename.endsWith(".zip");

        reply.header("Content-Type", isZip ? "application/zip" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        reply.header("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
        reply.header("Access-Control-Expose-Headers", "Content-Disposition");
        return reply.send(result.buffer);
      } catch (e: any) {
        if (e.message === "NO_DATE" || e.message === "NO_EMPLOYEES") {
          return reply.code(400).send({ error: "Не хватает данных для графика" });
        }
        app.log.error(e);
        return reply.code(500).send({ error: "Ошибка генерации Excel" });
      }
    });

    app.post("/update-email", async (req, reply) => {
      try {
        const token = req.headers.authorization?.split(" ")[1];
        if (!token) return reply.code(401).send({ error: "Unauthorized" });
        const decoded = app.jwt.verify(token) as any;
        
        const { email } = req.body;
        if (!email) return reply.code(400).send({ error: "Email обязателен" });

        await authService.updateEmail(decoded.sub, email);
        return { ok: true };
      } catch (e: any) {
        if (e.message === "EMAIL_TAKEN") return reply.code(409).send({ error: "Этот email уже занят" });
        return reply.code(500).send({ error: "Ошибка обновления почты" });
      }
    });

    app.post("/reset-password", async (req, reply) => {
      try {
        const { email } = req.body as { email?: string };
        if (!email) return reply.code(400).send({ error: "Email обязателен" });
        const result = await authService.resetPassword(email);
        return { ok: true, mailSent: result?.mailSent ?? false };
      } catch (e: any) {
        app.log.error(e);
        return reply.code(500).send({ error: "Ошибка восстановления пароля" });
      }
    });

    app.post("/login", async (req, reply) => {
        const parsed = loginSchema.safeParse(req.body);
        if (!parsed.success) {
            return reply.code(400).send({ error: parsed.error.flatten() });
        }

        try {
            const user = await authService.login(parsed.data);
            const token = app.jwt.sign({
                sub: user.id,
                orgId: user.orgId,
                role: user.role,
            });
            return { user, token };
        } catch (e: any) {
            if (e?.message === "INVALID_CREDENTIALS") {
                app.log.warn({ email: parsed.data.email }, "login: INVALID_CREDENTIALS");
                return reply.code(401).send({ error: "Неверный email или пароль" });
            }
            app.log.error({
                err: {
                    name: e?.name,
                    message: e?.message,
                    stack: e?.stack,
                    code: e?.code,
                    detail: e?.detail,
                },
            }, "login: unexpected error");
            return reply.code(500).send({ error: "Ошибка входа. Попробуйте позже." });
        }
    });
}
