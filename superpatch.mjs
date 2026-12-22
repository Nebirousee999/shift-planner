// apply-trial-fixes.mjs
// 1) start-trial: запрет повторного запуска триала (после перехода pro→free или после оплаты)
// 2) sendTrialEndingEmail: switch вместо if/else (default → return false)
// 3) runTrialReminders: guard от лишних писем (daysLeft < 0 и 0d после окончания триала)
import fs from 'fs';
import path from 'path';

if (!fs.existsSync('db/schema.ts') && fs.existsSync('shift-planner/db/schema.ts')) {
  process.chdir('shift-planner');
}

const read = (p) => fs.readFileSync(p, 'utf8');
const write = (p, content, hadCRLF) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, hadCRLF ? content.replace(/\n/g, '\r\n') : content, 'utf8');
};

// ─────────────────────────────────────────────────────────────
// 1. src/modules/payments/payments.routes.ts — guard в start-trial
// ─────────────────────────────────────────────────────────────
{
  const target = 'src/modules/payments/payments.routes.ts';
  if (!fs.existsSync(target)) {
    console.log('⚠️ ' + target + ' не найден, пропуск');
  } else {
    let raw = read(target);
    const had = /\r\n/.test(raw);
    let s = raw.replace(/\r\n/g, '\n');
    let changed = false;

    const oldHandler = [
      '  app.post("/start-trial", async (req, reply) => {',
      '    const { orgId } = req.user!;',
      '    try {',
      '      const { db } = await import("../../../db/client.js");',
      '      const { organizations } = await import("../../../db/schema.js");',
      '      const { eq } = await import("drizzle-orm");',
      '',
      '      const trialEndsAt = new Date();',
      '      trialEndsAt.setDate(trialEndsAt.getDate() + 14);',
      '',
      '      await db.update(organizations).set({',
      '        trialEndsAt,',
      '        tariffId: "pro",',
      '      }).where(eq(organizations.id, orgId));',
      '',
      '      return { success: true, trialEndsAt };',
      '    } catch (e: any) {',
      '      return reply.code(500).send({ error: "Ошибка активации триала" });',
      '    }',
      '  });',
    ].join('\n');

    const newHandler = [
      '  app.post("/start-trial", async (req, reply) => {',
      '    const { orgId } = req.user!;',
      '    try {',
      '      const { db } = await import("../../../db/client.js");',
      '      const { organizations } = await import("../../../db/schema.js");',
      '      const { eq } = await import("drizzle-orm");',
      '',
      '      const [org] = await db',
      '        .select({ trialEndsAt: organizations.trialEndsAt, tariffExpiresAt: organizations.tariffExpiresAt })',
      '        .from(organizations)',
      '        .where(eq(organizations.id, orgId));',
      '',
      '      if (!org) {',
      '        return reply.code(404).send({ error: "Организация не найдена" });',
      '      }',
      '',
      '      // 🛡️ Триал уже использовался (даже если истёк) — запрещаем повторно',
      '      if (org.trialEndsAt) {',
      '        return reply.code(409).send({',
      '          error: "Пробный период уже был использован",',
      '          code: "TRIAL_ALREADY_USED",',
      '        });',
      '      }',
      '',
      '      // 🛡️ У организации когда-либо была платная подписка',
      '      if (org.tariffExpiresAt) {',
      '        return reply.code(409).send({',
      '          error: "Пробный период недоступен после платной подписки",',
      '          code: "TRIAL_NOT_AVAILABLE",',
      '        });',
      '      }',
      '',
      '      const trialEndsAt = new Date();',
      '      trialEndsAt.setDate(trialEndsAt.getDate() + 14);',
      '',
      '      await db.update(organizations).set({',
      '        trialEndsAt,',
      '        tariffId: "pro",',
      '      }).where(eq(organizations.id, orgId));',
      '',
      '      return { success: true, trialEndsAt };',
      '    } catch (e: any) {',
      '      return reply.code(500).send({ error: "Ошибка активации триала" });',
      '    }',
      '  });',
    ].join('\n');

    if (s.includes(oldHandler)) {
      s = s.replace(oldHandler, newHandler);
      changed = true;
    }

    if (changed) {
      write(target, s, had);
      console.log('✓ payments.routes.ts: guard в start-trial (запрет повторного триала)');
    } else {
      console.log('⏭ payments.routes.ts: изменений не найдено (уже применено или формат изменился)');
    }
  }
}

// ─────────────────────────────────────────────────────────────
// 2. src/lib/mailer.service.ts — switch вместо if/else
// ─────────────────────────────────────────────────────────────
{
  const target = 'src/lib/mailer.service.ts';
  if (!fs.existsSync(target)) {
    console.log('⚠️ ' + target + ' не найден, пропуск');
  } else {
    let raw = read(target);
    const had = /\r\n/.test(raw);
    let s = raw.replace(/\r\n/g, '\n');
    let changed = false;

    const oldBlock = [
      '    let subject: string;',
      '    let lead: string;',
      '    let kind: string;',
      '    if (daysLeft === 3) {',
      '      subject = "Пробный период заканчивается через 3 дня";',
      '      lead = "Напоминаем, что пробный период для вашей организации заканчивается <b>" + formattedDate + "</b> (через 3 дня).";',
      '      kind = "trial_3d";',
      '    } else if (daysLeft === 1) {',
      '      subject = "Пробный период заканчивается завтра";',
      '      lead = "Пробный период для вашей организации заканчивается <b>завтра, " + formattedDate + "</b>.";',
      '      kind = "trial_1d";',
      '    } else {',
      '      subject = "Сегодня последний день пробного периода";',
      '      lead = "Сегодня, <b>" + formattedDate + "</b>, последний день пробного периода для вашей организации.";',
      '      kind = "trial_0d";',
      '    }',
    ].join('\n');

    const newBlock = [
      '    let subject: string;',
      '    let lead: string;',
      '    let kind: string;',
      '    switch (daysLeft) {',
      '      case 3:',
      '        subject = "Пробный период заканчивается через 3 дня";',
      '        lead = "Напоминаем, что пробный период для вашей организации заканчивается <b>" + formattedDate + "</b> (через 3 дня).";',
      '        kind = "trial_3d";',
      '        break;',
      '      case 1:',
      '        subject = "Пробный период заканчивается завтра";',
      '        lead = "Пробный период для вашей организации заканчивается <b>завтра, " + formattedDate + "</b>.";',
      '        kind = "trial_1d";',
      '        break;',
      '      case 0:',
      '        subject = "Сегодня последний день пробного периода";',
      '        lead = "Сегодня, <b>" + formattedDate + "</b>, последний день пробного периода для вашей организации.";',
      '        kind = "trial_0d";',
      '        break;',
      '      default:',
      '        console.warn("⚠️ sendTrialEndingEmail вызван с неожиданным daysLeft=" + daysLeft + " — пропускаем");',
      '        return false;',
      '    }',
    ].join('\n');

    if (s.includes(oldBlock)) {
      s = s.replace(oldBlock, newBlock);
      changed = true;
    }

    if (changed) {
      write(target, s, had);
      console.log('✓ mailer.service.ts: switch в sendTrialEndingEmail (default → return false)');
    } else {
      console.log('⏭ mailer.service.ts: изменений не найдено');
    }
  }
}

// ─────────────────────────────────────────────────────────────
// 3. src/lib/trial-reminder.service.ts — guard от лишних писем
// ─────────────────────────────────────────────────────────────
{
  const target = 'src/lib/trial-reminder.service.ts';
  if (!fs.existsSync(target)) {
    console.log('⚠️ ' + target + ' не найден, пропуск');
  } else {
    let raw = read(target);
    const had = /\r\n/.test(raw);
    let s = raw.replace(/\r\n/g, '\n');
    let changed = false;

    const oldBlock = [
      '    const trialDateStr = mskDateFmt.format(new Date(org.trialEndsAt));',
      '    const daysLeft = Math.round((toUtcMs(trialDateStr) - todayMs) / 86400000);',
      '',
      '    const phase = PHASES.find((p) => p.days === daysLeft);',
      '    if (!phase) continue;',
    ].join('\n');

    const newBlock = [
      '    const trialDateStr = mskDateFmt.format(new Date(org.trialEndsAt));',
      '    const daysLeft = Math.round((toUtcMs(trialDateStr) - todayMs) / 86400000);',
      '',
      '    // 🛡️ Триал уже прошёл — не шлём',
      '    if (daysLeft < 0) continue;',
      '',
      '    // 🛡️ «0d» — сегодня последний день, но если триал уже истёк по времени — не шлём',
      '    if (daysLeft === 0 && new Date(org.trialEndsAt).getTime() <= now.getTime()) continue;',
      '',
      '    const phase = PHASES.find((p) => p.days === daysLeft);',
      '    if (!phase) continue;',
    ].join('\n');

    if (s.includes(oldBlock)) {
      s = s.replace(oldBlock, newBlock);
      changed = true;
    }

    if (changed) {
      write(target, s, had);
      console.log('✓ trial-reminder.service.ts: guards от лишних писем');
    } else {
      console.log('⏭ trial-reminder.service.ts: изменений не найдено');
    }
  }
}

console.log('\nГотово. Пересоберите бэкенд (npm run build).');