import nodemailer from "nodemailer";
import { emailLogService } from "./email-log.service.js";

const pocht_01 = process.env.ADMIN_EMAIL;
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 1127,
  secure: Number(process.env.SMTP_PORT) === 465,
  name: "shift-planner.ru",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const smtpConfigured = () => !!(process.env.SMTP_USER && process.env.SMTP_PASS);

export const mailerService = {
  async sendPasswordEmail(to: string, name: string, password: string) {
    const subject = "Доступ к Планировщику смен";
    if (!smtpConfigured()) {
      console.log(`⚠️ SMTP не настроен. Письмо для ${to} не отправлено. Пароль: ${password}`);
      await emailLogService.record({ toEmail: to, subject, kind: "password", status: "skipped", error: "SMTP не настроен" });
      return false;
    }
    try {
      const info = await transporter.sendMail({
        from: `"Планировщик смен" <help@shift-planner.ru>`,
        replyTo: pocht_01,
        bcc: pocht_01,
        to,
        subject,
        headers: {
          "X-Mailer": "ShiftPlanner",
          "Precedence": "transaction",
        },
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b; line-height: 1.6;">
            <h2 style="color: #2563eb; margin-bottom: 16px;">Здравствуйте!</h2>
            <p style="font-size: 16px;">Для вас создан аккаунт в сервисе «Планировщик смен».</p>
            
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0;">
              <p style="margin: 0 0 8px 0;">Ваш логин: <b>${to}</b></p>
              <p style="margin: 0;">Ваш временный пароль: <b style="font-size: 20px; color: #2563eb; letter-spacing: 1px;">${password}</b></p>
            </div>
            
            <p style="font-size: 16px;">
              Войти в систему можно по ссылке: 
              <a href="https://shift-planner.ru/login" style="color: #2563eb; text-decoration: none; font-weight: bold;">shift-planner.ru/login</a>
            </p>
            
            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
            <p style="color: #64748b; font-size: 13px;">После входа рекомендуем сменить пароль в настройках профиля.</p>
          </div>
        `,
      });
      console.log("✅ [SMTP УСПЕХ] Письмо принято сервером!");
      console.log("   Кому:", to);
      console.log("   Ответ SMTP:", info.response);
      console.log("   Message ID:", info.messageId);
      await emailLogService.record({
        toEmail: to,
        subject,
        kind: "password",
        status: "sent",
        messageId: info.messageId,
        smtpResponse: info.response,
      });
      return true;
    } catch (e: any) {
      console.error("❌ [SMTP ОШИБКА] Не удалось отправить письмо:", e);
      await emailLogService.record({
        toEmail: to,
        subject,
        kind: "password",
        status: "error",
        error: e?.message ?? String(e),
      });
      return false;
    }
  },

  async sendSupportEmail(fromEmail: string, message: string, shortId: string, images: string[] = []) {
    const subject = `Обращение в поддержку #${shortId}`;
    const to = pocht_01 || "";
    const attachments = images.map((b64, i) => {
      const base64Data = b64.replace(/^data:image\/\w+;base64,/, "");
      return {
        filename: `image-${i + 1}.png`,
        content: base64Data,
        encoding: "base64" as const,
      };
    });

    if (!smtpConfigured()) {
      await emailLogService.record({ toEmail: to, lookupEmail: fromEmail, subject, kind: "support_admin", status: "skipped", error: "SMTP не настроен" });
      return false;
    }

    try {
      const info = await transporter.sendMail({
        from: `"Поддержка" <help@shift-planner.ru>`,
        to,
        replyTo: fromEmail,
        subject,
        html: `<p>От: ${fromEmail}</p><p>${message}</p><p>${images.length > 0 ? `Прикреплено фото: ${images.length}` : ""}</p>`,
        attachments,
      });
      await emailLogService.record({
        toEmail: to,
        lookupEmail: fromEmail,
        subject,
        kind: "support_admin",
        status: "sent",
        messageId: info.messageId,
        smtpResponse: info.response,
      });
      return true;
    } catch (e: any) {
      await emailLogService.record({
        toEmail: to,
        lookupEmail: fromEmail,
        subject,
        kind: "support_admin",
        status: "error",
        error: e?.message ?? String(e),
      });
      return false;
    }
  },

  async sendSupportReply(to: string, message: string) {
    const subject = "Ответ службы поддержки";
    if (!smtpConfigured()) {
      await emailLogService.record({ toEmail: to, subject, kind: "support_reply", status: "skipped", error: "SMTP не настроен" });
      return false;
    }
    try {
      const info = await transporter.sendMail({
        from: `"Поддержка" <help@shift-planner.ru>`,
        to,
        subject,
        html: `<p>${message}</p>`,
      });
      await emailLogService.record({
        toEmail: to,
        subject,
        kind: "support_reply",
        status: "sent",
        messageId: info.messageId,
        smtpResponse: info.response,
      });
      return true;
    } catch (e: any) {
      await emailLogService.record({
        toEmail: to,
        subject,
        kind: "support_reply",
        status: "error",
        error: e?.message ?? String(e),
      });
      return false;
    }
  },

  async sendWelcomeEmail(to: string, name: string, password: string, excelBuffer: Buffer | null, attachmentName?: string) {
    const subject = "Ваш график смен готов и сохранен!";
    if (!smtpConfigured()) {
      console.log(`⚠️ SMTP не настроен. Письмо для ${to} не отправлено. Пароль: ${password}`);
      await emailLogService.record({ toEmail: to, subject, kind: "welcome", status: "skipped", error: "SMTP не настроен" });
      return false;
    }
    try {
      const attachments = [];
      if (excelBuffer) {
        const filename = attachmentName || "График_на_месяц.xlsx";
        const lower = filename.toLowerCase();
        let contentType = "application/octet-stream";
        if (lower.endsWith(".zip")) contentType = "application/zip";
        else if (lower.endsWith(".xlsx")) contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        else if (lower.endsWith(".docx")) contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        else if (lower.endsWith(".pdf")) contentType = "application/pdf";
        attachments.push({
          filename,
          content: excelBuffer,
          contentType,
        });
      }

      const info = await transporter.sendMail({
        from: `"Планировщик смен" <help@shift-planner.ru>`,
        to,
        subject,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b; line-height: 1.6;">
            <h2 style="color: #2563eb; margin-bottom: 16px;">Здравствуйте!</h2>
            <p style="font-size: 16px;">Ваш график успешно сохранен в личном кабинете «Планировщик смен».</p>
            
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0;">
              <p style="margin: 0 0 8px 0;">Ваш логин: <b>${to}</b></p>
              <p style="margin: 0;">Ваш пароль для входа: <b style="font-size: 18px; color: #2563eb; letter-spacing: 1px;">${password}</b></p>
            </div>
            
            ${excelBuffer ? '<p style="font-size: 16px;">Excel-файл с графиком прикреплен к этому письму.</p>' : ''}
            
            <p style="font-size: 16px; margin-top: 24px;">
              <a href="https://shift-planner.ru/login" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Войти в личный кабинет</a>
            </p>
            <p style="font-size: 12px; color: #64748b; margin-top: 24px;">Вы получили это письмо, так как сохранили график на сайте shift-planner.ru</p>
          </div>
        `,
        attachments,
      });
      await emailLogService.record({
        toEmail: to,
        subject,
        kind: "welcome",
        status: "sent",
        messageId: info.messageId,
        smtpResponse: info.response,
      });
      return true;
    } catch (e: any) {
      console.error("❌ [SMTP ОШИБКА] sendWelcomeEmail:", e);
      await emailLogService.record({
        toEmail: to,
        subject,
        kind: "welcome",
        status: "error",
        error: e?.message ?? String(e),
      });
      return false;
    }
  },

  async sendBotLinkEmail(to: string, name: string, link: string) {
    const subject = "Ссылка на бота MAX";
    if (!smtpConfigured()) {
      console.log(`⚠️ SMTP не настроен. Письмо для ${to} не отправлено.`);
      await emailLogService.record({ toEmail: to, subject, kind: "bot_link", status: "skipped", error: "SMTP не настроен" });
      return false;
    }

    let formattedLink = link.startsWith("@") ? `https://max.ru/${link.slice(1)}` : link;
    if (!formattedLink.startsWith("http")) {
      formattedLink = `https://max.ru/${formattedLink}`;
    }

    try {
      const info = await transporter.sendMail({
        from: `"Планировщик смен" <help@shift-planner.ru>`,
        to,
        subject,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b; line-height: 1.6;">
            <h2 style="color: #2563eb; margin-bottom: 16px;">Здравствуйте!</h2>
            <p style="font-size: 16px;">Руководитель настроил бота в мессенджере MAX для вашей компании.</p>
            <p style="font-size: 16px;">Перейдите по ссылке и нажмите «Начать», чтобы получать уведомления о ваших сменах:</p>
            <div style="margin: 24px 0;">
              <a href="${formattedLink}" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Открыть бота в MAX</a>
            </div>
            <p style="font-size: 12px; color: #64748b;">Если кнопка не работает, скопируйте ссылку: <br/> <a href="${formattedLink}" style="color: #2563eb;">${formattedLink}</a></p>
          </div>
        `,
      });
      await emailLogService.record({
        toEmail: to,
        subject,
        kind: "bot_link",
        status: "sent",
        messageId: info.messageId,
        smtpResponse: info.response,
      });
      return true;
    } catch (e: any) {
      console.error("❌ [SMTP ОШИБКА] Не удалось отправить ссылку на бота:", e);
      await emailLogService.record({
        toEmail: to,
        subject,
        kind: "bot_link",
        status: "error",
        error: e?.message ?? String(e),
      });
      return false;
    }
  },

  async sendTrialEndingEmail(
    to: string,
    name: string,
    daysLeft: number,
    trialEndDate: string,
    meta?: { userId?: string | null; orgId?: string | null }
  ) {
    const formattedDate = new Date(trialEndDate + "T00:00:00Z").toLocaleDateString("ru-RU", {
      timeZone: "UTC",
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    let subject: string;
    let lead: string;
    let kind: string;
    switch (daysLeft) {
      case 3:
        subject = "Пробный период заканчивается через 3 дня";
        lead = "Напоминаем, что пробный период для вашей организации заканчивается <b>" + formattedDate + "</b> (через 3 дня).";
        kind = "trial_3d";
        break;
      case 1:
        subject = "Пробный период заканчивается завтра";
        lead = "Пробный период для вашей организации заканчивается <b>завтра, " + formattedDate + "</b>.";
        kind = "trial_1d";
        break;
      case 0:
        subject = "Сегодня последний день пробного периода";
        lead = "Сегодня, <b>" + formattedDate + "</b>, последний день пробного периода для вашей организации.";
        kind = "trial_0d";
        break;
      default:
        console.warn("⚠️ sendTrialEndingEmail вызван с неожиданным daysLeft=" + daysLeft + " — пропускаем");
        return false;
    }

    if (!smtpConfigured()) {
      console.log("⚠️ SMTP не настроен. Trial-письмо (" + daysLeft + " дн.) для " + to + " не отправлено.");
      await emailLogService.record({
        userId: meta?.userId ?? null,
        orgId: meta?.orgId ?? null,
        toEmail: to,
        subject,
        kind,
        status: "skipped",
        error: "SMTP не настроен",
      });
      return false;
    }

    const greeting = name ? ", " + name : "";

    try {
      const info = await transporter.sendMail({
        from: '"Планировщик смен" <help@shift-planner.ru>',
        replyTo: pocht_01,
        bcc: pocht_01,
        to,
        subject,
        headers: {
          "X-Mailer": "ShiftPlanner",
          "Precedence": "transaction",
        },
        html:
          '<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b; line-height: 1.6;">' +
          '<h2 style="color: #2563eb; margin-bottom: 16px;">Здравствуйте' + greeting + '!</h2>' +
          '<p style="font-size: 16px;">' + lead + '</p>' +
          '<div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0;">' +
          '<p style="margin: 0;">Дата окончания пробного периода: <b>' + formattedDate + '</b></p>' +
          '</div>' +
          '<p style="font-size: 16px;">Чтобы сохранить доступ к расписанию, документам и аналитике, продлите тариф заранее.</p>' +
          '<p style="margin: 24px 0;"><a href="https://shift-planner.ru/wallet" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Продлить тариф</a></p>' +
          '<hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />' +
          '<p style="color: #64748b; font-size: 13px;">Вы получили это письмо, так как зарегистрированы в сервисе «Планировщик смен».</p>' +
          '</div>',
      });
      console.log("✅ Trial-письмо (" + daysLeft + " дн.) отправлено: " + to);
      console.log("   Message ID:", info.messageId, "| SMTP:", info.response);
      await emailLogService.record({
        userId: meta?.userId ?? null,
        orgId: meta?.orgId ?? null,
        toEmail: to,
        subject,
        kind,
        status: "sent",
        messageId: info.messageId,
        smtpResponse: info.response,
      });
      return true;
    } catch (e: any) {
      console.error("❌ [SMTP ОШИБКА] sendTrialEndingEmail:", e);
      await emailLogService.record({
        userId: meta?.userId ?? null,
        orgId: meta?.orgId ?? null,
        toEmail: to,
        subject,
        kind,
        status: "error",
        error: e?.message ?? String(e),
      });
      return false;
    }
  },
};
