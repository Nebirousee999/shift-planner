import { desc, eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import { emailLogs, users } from "../../db/schema.js";

export type RecordEmailLogInput = {
  userId?: string | null;
  orgId?: string | null;
  toEmail: string;
  subject: string;
  kind: string;
  status: "sent" | "error" | "skipped";
  messageId?: string | null;
  smtpResponse?: string | null;
  error?: string | null;
  lookupEmail?: string | null;
};

export const emailLogService = {
  async record(input: RecordEmailLogInput) {
    try {
      let userId = input.userId ?? null;
      let orgId = input.orgId ?? null;

      if (!userId) {
        const lookup = String(input.lookupEmail || input.toEmail || "").trim().toLowerCase();
        if (lookup) {
          const [u] = await db
            .select({ id: users.id, orgId: users.orgId })
            .from(users)
            .where(eq(users.email, lookup))
            .limit(1);
          if (u) {
            userId = u.id;
            if (!orgId) orgId = u.orgId;
          }
        }
      }

      await db.insert(emailLogs).values({
        userId,
        orgId,
        toEmail: input.toEmail || "",
        subject: input.subject || "",
        kind: input.kind,
        status: input.status,
        messageId: input.messageId ?? null,
        smtpResponse: input.smtpResponse ? String(input.smtpResponse).slice(0, 500) : null,
        error: input.error ?? null,
      });
    } catch (e) {
      console.error("❌ [email_logs] Не удалось записать лог письма:", e);
    }
  },

  async listByUser(userId: string, limit = 100) {
    const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 200);
    return db
      .select()
      .from(emailLogs)
      .where(eq(emailLogs.userId, userId))
      .orderBy(desc(emailLogs.sentAt))
      .limit(safeLimit);
  },
};
