import { and, eq, isNotNull, or } from "drizzle-orm";
import { db } from "../../db/client.js";
import { organizations, users, trialEmailLog } from "../../db/schema.js";
import { mailerService } from "./mailer.service.js";
import { notificationsService } from "../modules/notifications/notifications.service.js";

const MSK_TZ = "Europe/Moscow";

const mskDateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: MSK_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const mskHourFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: MSK_TZ,
  hour: "2-digit",
  hour12: false,
});

const PHASES = [
  { days: 3, kind: "3d" },
  { days: 1, kind: "1d" },
  { days: 0, kind: "0d" },
];

function toUtcMs(dateStr: string): number {
  return Date.parse(dateStr + "T00:00:00Z");
}

export async function runTrialReminders(options: { ignoreHourWindow?: boolean } = {}) {
  const now = new Date();
  const mskHour = Number(mskHourFmt.format(now));
  if (!options.ignoreHourWindow && (mskHour < 9 || mskHour > 21)) return;

  const todayStr = mskDateFmt.format(now);
  const todayMs = toUtcMs(todayStr);

  const orgs = await db
    .select({
      orgId: organizations.id,
      trialEndsAt: organizations.trialEndsAt,
      tariffExpiresAt: organizations.tariffExpiresAt,
    })
    .from(organizations)
    .where(isNotNull(organizations.trialEndsAt));

  for (const org of orgs) {
    if (!org.trialEndsAt) continue;
    if (org.tariffExpiresAt && new Date(org.tariffExpiresAt).getTime() > now.getTime()) continue;

    const trialDateStr = mskDateFmt.format(new Date(org.trialEndsAt));
    const daysLeft = Math.round((toUtcMs(trialDateStr) - todayMs) / 86400000);

    // 🛡️ Триал уже прошёл — не шлём
    if (daysLeft < 0) continue;

    // 🛡️ «0d» — сегодня последний день, но если триал уже истёк по времени — не шлём
    if (daysLeft === 0 && new Date(org.trialEndsAt).getTime() <= now.getTime()) continue;

    const phase = PHASES.find((p) => p.days === daysLeft);
    if (!phase) continue;

    const recipients = await db
      .select({ id: users.id, email: users.email, name: users.name })
      .from(users)
      .where(
        and(
          eq(users.orgId, org.orgId),
          or(eq(users.role, "OWNER"), eq(users.role, "MANAGER"))
        )
      );

    for (const r of recipients) {
      const already = await db
        .select({ id: trialEmailLog.id })
        .from(trialEmailLog)
        .where(
          and(
            eq(trialEmailLog.orgId, org.orgId),
            eq(trialEmailLog.userId, r.id),
            eq(trialEmailLog.kind, phase.kind),
            eq(trialEmailLog.trialEndDate, trialDateStr)
          )
        )
        .limit(1);
      if (already.length > 0) continue;

      const sent = await mailerService.sendTrialEndingEmail(
        r.email,
        r.name,
        phase.days,
        trialDateStr,
        { userId: r.id, orgId: org.orgId }
      );
      if (sent) {
        await db
          .insert(trialEmailLog)
          .values({
            orgId: org.orgId,
            userId: r.id,
            kind: phase.kind,
            trialEndDate: trialDateStr,
          })
          .onConflictDoNothing();

        const promoTitle =
          phase.days === 3
            ? "Новогодняя скидка 65% на Pro — пробный период заканчивается через 3 дня"
            : phase.days === 1
            ? "Новогодняя скидка 65% на Pro — пробный период заканчивается завтра"
            : "Новогодняя скидка 65% на Pro — сегодня последний день пробного периода";
        const promoMessage = "Промокод New2027_TRIAL65 даёт скидку 65% на тариф Pro. Продлите подписку в разделе «Кошелёк».";

        try {
          await notificationsService.create({
            orgId: org.orgId,
            userId: r.id,
            kind: "TRIAL_PROMO",
            title: promoTitle,
            message: promoMessage,
            relatedType: "trial_promo",
            payload: { promoCode: "New2027_TRIAL65", daysLeft: phase.days, trialEndDate: trialDateStr },
          });
        } catch (e) {
          console.error("⚠️ Не удалось создать in-app уведомление о промокоде:", e);
        }
      }
    }
  }
}
