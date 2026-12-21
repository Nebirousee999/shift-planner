import type { FastifyInstance } from "fastify";
import { eq, desc, inArray } from "drizzle-orm";
import { db } from "../../../db/client.js";
import { users, organizations } from "../../../db/schema.js";
import { usersService } from "../users/users.service.js";
import { emailLogService } from "../../lib/email-log.service.js";

export async function adminRoutes(app: FastifyInstance) {
  app.addHook("preHandler", app.authenticate);
  app.addHook("preHandler", app.requireRole(["OWNER"]));

  // ─── Получение списка ВСЕХ пользователей ───
  app.get("/db-info", async (req, reply) => {
    const { sub: userId } = req.user!;
    const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId));
    
    const superAdmin = process.env.ADMIN_EMAIL || "prihodko999@inbox.ru";
    if (user?.email !== superAdmin) {
      return reply.code(403).send({ error: "Доступ только для администратора сервиса" });
    }

    const allUsers = await db.select().from(users).orderBy(desc(users.createdAt));
    const allOrgs = await db.select({
      id: organizations.id,
      name: organizations.name,
      tariffId: organizations.tariffId,
      trialEndsAt: organizations.trialEndsAt,
      tariffExpiresAt: organizations.tariffExpiresAt,
    }).from(organizations);
    const orgMap = new Map(allOrgs.map((o) => [o.id, o]));

    return allUsers.map((u) => {
      const org = orgMap.get(u.orgId);
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        orgId: u.orgId,
        orgName: org?.name || "—",
        tariffId: org?.tariffId ?? "free",
        trialEndsAt: org?.trialEndsAt ?? null,
        tariffExpiresAt: org?.tariffExpiresAt ?? null,
        createdAt: u.createdAt,
      };
    });
  });

  // ─── Массовое удаление пользователей ───
  app.delete("/users", async (req, reply) => {
    const { sub: adminId } = req.user!;
    const [admin] = await db.select({ email: users.email }).from(users).where(eq(users.id, adminId));
    
    const superAdmin = process.env.ADMIN_EMAIL || "prihodko999@inbox.ru";
    if (admin?.email !== superAdmin) {
      return reply.code(403).send({ error: "Доступ только для администратора сервиса" });
    }

    const { userIds } = req.body as { userIds: string[] };
    if (!Array.isArray(userIds) || userIds.length === 0) {
      return reply.code(400).send({ error: "Нет ID для удаления" });
    }

    let deletedCount = 0;
    const deletedOrgIds = new Set<string>();

    const targets = await db
      .select({ id: users.id, role: users.role, orgId: users.orgId, email: users.email })
      .from(users)
      .where(inArray(users.id, userIds));

    const ownerTargets = targets.filter((t) => t.role === "OWNER");
    const otherTargets = targets.filter((t) => t.role !== "OWNER");

    // Сначала удаляем владельцев — вместе с их организацией и всеми сотрудниками (каскад в БД)
    for (const t of ownerTargets) {
      if (deletedOrgIds.has(t.orgId)) continue;
      if (t.id === adminId || t.email === superAdmin) continue;
      try {
        await db.delete(organizations).where(eq(organizations.id, t.orgId));
        deletedOrgIds.add(t.orgId);
        deletedCount++;
      } catch (e) {
        console.error("Admin delete org error for owner", t.id, e);
      }
    }

    // Затем оставшихся сотрудников/менеджеров (если их организация уже удалена — пропускаем)
    for (const t of otherTargets) {
      if (deletedOrgIds.has(t.orgId)) {
        deletedCount++;
        continue;
      }
      if (t.id === adminId || t.email === superAdmin) continue;
      try {
        await usersService.remove(t.id, t.orgId, adminId);
        deletedCount++;
      } catch (e) {
        console.error("Admin delete error for user", t.id, e);
      }
    }

    return { success: true, deletedCount };
  });

  // ─── Логи отправленных писем по пользователю ───
  app.get("/users/:id/email-logs", async (req, reply) => {
    const { sub: adminId } = req.user!;
    const [admin] = await db.select({ email: users.email }).from(users).where(eq(users.id, adminId));

    const superAdmin = process.env.ADMIN_EMAIL || "prihodko999@inbox.ru";
    if (admin?.email !== superAdmin) {
      return reply.code(403).send({ error: "Доступ только для администратора сервиса" });
    }

    const { id } = req.params as { id: string };
    const { limit } = (req.query as { limit?: string }) || {};
    const logs = await emailLogService.listByUser(id, limit ? Number(limit) : 100);
    return logs;
  });
}
