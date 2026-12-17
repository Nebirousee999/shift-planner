import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { shiftTemplatesService } from "./shift-templates.service.js";

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const createSchema = z.object({
    name: z.string().min(2).max(100),
    startTime: z.string().regex(timeRegex, "Формат: HH:MM"),
    endTime: z.string().regex(timeRegex, "Формат: HH:MM"),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    type: z.enum(["day", "night"]).optional(),
}).refine((d) => d.startTime !== d.endTime, {
    message: "Время начала и окончания не должно совпадать",
    path: ["endTime"],
});

const updateSchema = z.object({
    name: z.string().min(2).max(100).optional(),
    startTime: z.string().regex(timeRegex, "Формат: HH:MM").optional(),
    endTime: z.string().regex(timeRegex, "Формат: HH:MM").optional(),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    type: z.enum(["day", "night"]).optional(),
}).refine((d) => {
    if (d.startTime !== undefined && d.endTime !== undefined) {
        return d.startTime !== d.endTime;
    }
    return true;
}, {
    message: "Время начала и окончания не должно совпадать",
    path: ["endTime"],
});

export async function shiftTemplatesRoutes(app: FastifyInstance) {
    // Только авторизация, без проверки роли
    app.addHook("preHandler", app.authenticate);

    // Читать могут все
    app.get("/", async (req) => {
        const { orgId } = req.user!;
        return shiftTemplatesService.list(orgId);
    });

    // Создавать/менять/удалять — только OWNER и MANAGER
    app.post(
        "/",
        { preHandler: app.requireRole(["OWNER", "MANAGER"]) },
        async (req, reply) => {
            const parsed = createSchema.safeParse(req.body);
            if (!parsed.success) {
                return reply.code(400).send({ error: parsed.error.flatten() });
            }
            try {
                const { orgId } = req.user!;
                const template = await shiftTemplatesService.create({ ...parsed.data, orgId });
                return reply.code(201).send(template);
            } catch (e: any) {
                if (e.message === "TEMPLATE_NAME_TAKEN") {
                    return reply.code(409).send({ error: "Шаблон с таким названием уже существует" });
                }
                app.log.error(e);
                return reply.code(500).send({ error: "Ошибка создания шаблона" });
            }
        }
    );

    app.patch<{ Params: { id: string } }>(
        "/:id",
        { preHandler: app.requireRole(["OWNER", "MANAGER"]) },
        async (req, reply) => {
            const parsed = updateSchema.safeParse(req.body);
            if (!parsed.success) {
                return reply.code(400).send({ error: parsed.error.flatten() });
            }
            try {
                const { orgId } = req.user!;
                const updated = await shiftTemplatesService.update({
                    id: req.params.id,
                    orgId,
                    ...parsed.data,
                });
                if (!updated) return reply.code(404).send({ error: "Шаблон не найден" });
                return updated;
            } catch (e: any) {
                if (e.message === "TEMPLATE_NAME_TAKEN") {
                    return reply.code(409).send({ error: "Шаблон с таким названием уже существует" });
                }
                app.log.error(e);
                return reply.code(500).send({ error: "Ошибка обновления шаблона" });
            }
        }
    );

    app.delete<{ Params: { id: string } }>(
        "/:id",
        { preHandler: app.requireRole(["OWNER", "MANAGER"]) },
        async (req, reply) => {
            const { orgId } = req.user!;
            const deleted = await shiftTemplatesService.remove(req.params.id, orgId);
            if (!deleted) return reply.code(404).send({ error: "Шаблон не найден" });
            return { success: true };
        }
    );
}