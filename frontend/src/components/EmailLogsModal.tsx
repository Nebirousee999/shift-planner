import { useEffect, useState } from "react";
import { X, Mail, Loader2, AlertCircle, CheckCircle2, MinusCircle } from "lucide-react";
import { adminApi, type AdminEmailLog, type AdminUserInfo } from "../api/admin";

const KIND_LABELS: Record<string, string> = {
  password: "Пароль",
  welcome: "Приветственное",
  support_admin: "Заявка в поддержку",
  support_reply: "Ответ поддержки",
  bot_link: "Ссылка на MAX",
  trial_3d: "Триал: 3 дня",
  trial_1d: "Триал: 1 день",
  trial_0d: "Триал: сегодня",
};

function kindLabel(kind: string) {
  return KIND_LABELS[kind] || kind;
}

function StatusBadge({ status }: { status: string }) {
  if (status === "sent") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200">
        <CheckCircle2 className="w-3 h-3" /> Отправлено
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-semibold bg-rose-100 text-rose-700 ring-1 ring-rose-200">
        <AlertCircle className="w-3 h-3" /> Ошибка
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-700 ring-1 ring-amber-200">
      <MinusCircle className="w-3 h-3" /> {status || "Пропущено"}
    </span>
  );
}

export default function EmailLogsModal({
  user,
  onClose,
}: {
  user: AdminUserInfo;
  onClose: () => void;
}) {
  const [logs, setLogs] = useState<AdminEmailLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    adminApi
      .getEmailLogs(user.id, 100)
      .then((data) => {
        if (!cancelled) setLogs(data);
      })
      .catch((e) => {
        if (!cancelled) setError(e?.response?.data?.error ?? "Не удалось загрузить логи писем");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Шапка */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-brand-50 flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5 text-brand-600" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-slate-900 text-base">
                Логи отправленных писем
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {user.name} · <span className="font-mono">{user.email}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Тело */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-6 h-6 animate-spin text-brand-600" />
            </div>
          ) : error ? (
            <div className="p-8 text-center text-rose-600 text-sm">{error}</div>
          ) : logs.length === 0 ? (
            <div className="p-10 text-center text-slate-400 text-sm">
              Писем для этого пользователя пока нет
            </div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Дата</th>
                  <th className="px-4 py-3 whitespace-nowrap">Тип</th>
                  <th className="px-4 py-3">Кому</th>
                  <th className="px-4 py-3">Тема</th>
                  <th className="px-4 py-3 whitespace-nowrap">Статус</th>
                  <th className="px-4 py-3">Детали</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/60 transition-colors align-top">
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(l.sentAt).toLocaleString("ru-RU")}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center text-[10px] px-2 py-0.5 rounded-full font-semibold bg-slate-100 text-slate-700 ring-1 ring-slate-200 whitespace-nowrap">
                        {kindLabel(l.kind)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 break-all">{l.toEmail}</td>
                    <td className="px-4 py-3 text-xs text-slate-800">{l.subject}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={l.status} />
                    </td>
                    <td className="px-4 py-3 text-[11px] font-mono text-slate-500 break-all">
                      {l.error ? (
                        <span className="text-rose-600">{l.error}</span>
                      ) : (
                        <>
                          {l.messageId && <div>ID: {l.messageId}</div>}
                          {l.smtpResponse && <div className="text-slate-400">SMTP: {l.smtpResponse}</div>}
                          {!l.messageId && !l.smtpResponse && <span className="text-slate-300">—</span>}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
