import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  FileText,
  Download,
  Trash2,
  ChevronLeft,
  Sparkles,
  AlertCircle,
  ClipboardList,
  Shield,
  Briefcase,
  FileCheck2,
  Heart,
  ScrollText,
  BookOpen,
  Upload,
  FileDown,
  Check,
  Eye,
  HelpCircle,
  FileSpreadsheet,
  Package,
  Lock,
  Loader2,
  X,
} from "lucide-react";
import { alertDialog } from "../store/dialogs";
import { useDocuments } from "../store/documents";
import { documentsApi, type DocumentType } from "../api/documents";
import { customTemplatesApi } from "../api/customTemplates";
import { batchApi } from "../api/batch";
import { organizationApi, type Organization } from "../api/organization";
import { useOrganization } from "../store/organization";
import { meApi, type Colleague } from "../api/me";
import { api } from "../api/client";
import NavBar from "../components/NavBar";
import { useAuth } from "../store/auth";
import { trackEvent, trackOnce } from "../lib/metrika";
import DocxPreviewModal from "../components/DocxPreviewModal";
import { generateDemoDocxBlob } from "../lib/demoDocx";

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${day}.${month}.${year} ${hh}:${mm}`;
}

function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getCategoryIcon(category: string): React.ElementType {
  switch (category) {
    case "Приказы":
      return ClipboardList;
    case "Инструкции":
      return BookOpen;
    case "Журналы":
      return ScrollText;
    case "Договоры":
      return Briefcase;
    case "Согласия":
      return Heart;
    case "Правила":
      return ScrollText;
    case "Заявления":
      return FileText;
    default:
      return FileText;
  }
}

function getDocMeta(type?: string | null): {
  icon: React.ElementType;
  bg: string;
  text: string;
} {
  if (!type) return { icon: FileText, bg: "bg-slate-100", text: "text-slate-600" };
  if (type.includes("safety")) {
    return { icon: Shield, bg: "bg-emerald-50", text: "text-emerald-600" };
  }
  if (type.includes("fire")) {
    return { icon: AlertCircle, bg: "bg-red-50", text: "text-red-600" };
  }
  if (type.includes("vacation")) {
    return { icon: Briefcase, bg: "bg-amber-50", text: "text-amber-600" };
  }
  if (type.includes("hire")) {
    return { icon: FileCheck2, bg: "bg-blue-50", text: "text-blue-600" };
  }
  if (type.includes("instruction")) {
    return { icon: BookOpen, bg: "bg-teal-50", text: "text-teal-600" };
  }
  if (type.includes("journal")) {
    return { icon: ScrollText, bg: "bg-indigo-50", text: "text-indigo-600" };
  }
  if (type.includes("contract")) {
    return { icon: Briefcase, bg: "bg-violet-50", text: "text-violet-600" };
  }
  if (type.includes("consent") || type.includes("personal")) {
    return { icon: Heart, bg: "bg-pink-50", text: "text-pink-600" };
  }
  if (type.includes("rules")) {
    return { icon: ScrollText, bg: "bg-slate-100", text: "text-slate-600" };
  }
  return { icon: FileText, bg: "bg-slate-100", text: "text-slate-600" };
}

// Поля, которые заполняются автоматически (скрыты из формы)
const HIDDEN_FIELDS = [
  "orgName",
  "city",
  "directorName",
  "director",
  "headName",
  "orgInn",
  "orgAddress",
  "responsiblePosition",
  "employeePosition",
  "position",
  "personPosition",
];

export default function DocumentsPage() {
  const { user } = useAuth();
  const {
    templates,
    generated,
    loading,
    error,
    fetchTemplates,
    fetchGenerated,
    generate,
    remove,
    download,
  } = useDocuments();

  const [selected, setSelected] = useState<DocumentType | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [multiSelectValues, setMultiSelectValues] = useState<
    Record<string, string[]>
  >({});
  const [generating, setGenerating] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [previewName, setPreviewName] = useState("");

  const orgStore = useOrganization((s) => s.org);
  const isTrial = orgStore?.trialEndsAt && new Date(orgStore.trialEndsAt) > new Date();
  const isPaid = orgStore?.tariffExpiresAt && new Date(orgStore.tariffExpiresAt) > new Date();
  const effectiveTariff = isTrial ? "pro" : (isPaid ? orgStore?.tariffId : "free");
  const isFree = effectiveTariff === "free";

  const navigate = useNavigate();
  const [lockedModalOpen, setLockedModalOpen] = useState(false);
  const [org, setOrg] = useState<Organization | null>(null);
  const [colleagues, setColleagues] = useState<Colleague[]>([]);

  // Свой шаблон
  const [useCustom, setUseCustom] = useState(false);
  const [customExists, setCustomExists] = useState(false);
  const [customFileName, setCustomFileName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Массовая генерация из Excel
  const [useBatch, setUseBatch] = useState(false);
  const [batchFile, setBatchFile] = useState<File | null>(null);
  const [batchGenerating, setBatchGenerating] = useState(false);

  // Стейты для панели гостя (регистрация при генерации)
  const [showEmailPanel, setShowEmailPanel] = useState(false);
  const [guestEmail, setGuestEmail] = useState("");
  const [emailMode, setEmailMode] = useState<"input" | "login">("input");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState(false);
  const [sentNote, setSentNote] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [emailError, setEmailError] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [demoPreviewData, setDemoPreviewData] = useState<{ title: string, content: React.ReactNode } | null>(null);
  const [pendingAction, setPendingAction] = useState<"generate" | "generateCustom" | "generateBatch" | null>(null);
  const isSubmittingRef = useRef(false); // Жесткая защита от двойных кликов
  const isGuestUser = !localStorage.getItem("token") || localStorage.getItem("token") === "guest-mock" || localStorage.getItem("isGuest") === "true";

  useEffect(() => {
    fetchTemplates();
    fetchGenerated();
    organizationApi.get().then(setOrg).catch(() => {});
    meApi.colleagues().then(setColleagues).catch(() => {});
  }, [fetchTemplates, fetchGenerated]);

  const buildFinalParams = (): Record<string, any> => {
    const params: Record<string, any> = { ...formValues };
    for (const [key, ids] of Object.entries(multiSelectValues)) {
      params[key] = ids;
    }
    return params;
  };

  const openForm = (tpl: DocumentType) => {
    setSelected(tpl);
    const initial: Record<string, string> = {};
    const initialMulti: Record<string, string[]> = {};

    for (const f of tpl.fields) {
      if (f.name === "orgName" && org?.name) {
        initial[f.name] = org.name;
      } else if (f.name === "city" && org?.city) {
        initial[f.name] = org.city;
      } else if (f.name === "directorName" || f.name === "director" || f.name === "headName") {
        // Берем из карточки организации, либо из профиля владельца
        initial[f.name] = org?.directorName || user?.name || "";
      } else if (f.name === "orgInn" && org?.inn) {
        initial[f.name] = org.inn;
      } else if (f.name === "orgAddress" && org?.legalAddress) {
        initial[f.name] = org.legalAddress;
      } else if (f.type === "date" && !f.defaultValue) {
        initial[f.name] = todayISO();
      } else if (f.type === "employee_select" && !f.defaultValue) {
        initial[f.name] = "";
      } else if (f.type === "employee_multi_select") {
        initialMulti[f.name] = colleagues.map((c) => c.id);
      } else {
        initial[f.name] = f.defaultValue ?? "";
      }
    }

    setFormValues(initial);
    setMultiSelectValues(initialMulti);
    setUseCustom(false);
    setUseBatch(false);
    setBatchFile(null);

    if (localStorage.getItem("isGuest") !== "true" && localStorage.getItem("token") && localStorage.getItem("token") !== "guest-mock") {
      customTemplatesApi
        .check(tpl.id)
        .then((r) => {
          setCustomExists(r.exists);
          setCustomFileName(r.fileName);
          // Если шаблон уже загружен — включаем useCustom по умолчанию
          if (r.exists) setUseCustom(true);
        })
        .catch(() => {
          setCustomExists(false);
          setCustomFileName(null);
        });
    } else {
      setCustomExists(false);
      setCustomFileName(null);
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const closeForm = () => {
    setSelected(null);
    setFormValues({});
    setMultiSelectValues({});
    setUseCustom(false);
    setUseBatch(false);
    setBatchFile(null);
  };

  // ─── Общая валидация формы ───
  const validateForm = async (): Promise<boolean> => {
    if (!selected) return false;
    const params = buildFinalParams();
    for (const f of selected.fields) {
      if (
        f.required &&
        !HIDDEN_FIELDS.includes(f.name) &&
        f.type !== "employee_multi_select" &&
        !String(params[f.name] ?? "").trim()
      ) {
        await alertDialog(`Заполните поле: ${f.label}`, { title: "Ошибка", variant: "error" });
        return false;
      }
      if (
        f.required &&
        f.type === "employee_multi_select" &&
        (!params[f.name] || params[f.name].length === 0)
      ) {
        await alertDialog(`Выберите хотя бы одного сотрудника в поле «${f.label}»`, { title: "Ошибка", variant: "error" });
        return false;
      }
    }
    return true;
  };

  // ─── Ядро: только выполнение, без проверок гостя и ref ───
  const runGenerateCore = async (paramsOverride?: Record<string, any>) => {
    if (!selected) return;
    isSubmittingRef.current = true;
    setGenerating(true);
    try {
      const params = paramsOverride || buildFinalParams();
      if (selected.notStored) {
        await documentsApi.generateStream(selected.id, params);
        closeForm();
        return;
      }
      const doc = await generate(selected.id, params);
      console.log("[Generate] Ответ от сервера:", doc);
      
      // 1. Сразу закрываем форму
      closeForm();

      // 2. Защита: если generate вернул объект без id, берем id из свежего списка истории
      let docId = doc?.id;
      let docTitle = doc?.title || selected.title;
      
      if (!docId) {
        console.warn("[Generate] id не пришел, перезапрашиваем историю...");
        await fetchGenerated();
        // Берем последний созданный документ
        // (он должен быть первым в массиве, так как сортировка по дате создания)
        if (generated.length > 0) {
          docId = generated[0].id;
          docTitle = generated[0].title;
        }
      }

      if (!docId) {
        await alertDialog("Документ создан, но не удалось получить его ID для скачивания. Проверьте историю ниже.", { title: "Не удалось скачать", variant: "error" });
        return;
      }

      // 3. Автоматически скачиваем файл
      try {
        await documentsApi.download(docId, `${docTitle}.docx`);
        // Показываем красивое кастомное окно успеха
        await alertDialog(`Документ «${docTitle}» создан и скачан!\n\nВы также можете найти его в истории ниже.`, { title: "Успешно", variant: "success" });
      } catch (e: any) {
        console.error("[Generate] Download error details:", e);
        // Если скачивание упало, честно сообщаем, что файл есть в истории
        await alertDialog(`Документ сохранён в истории, но не скачался: ${e.message ?? "ошибка"}.\nВы можете скачать его вручную из истории.`, { title: "Ошибка скачивания", variant: "error" });
      }
    } catch (e: any) {
      alert(e.response?.data?.error ?? e.message ?? "Ошибка генерации");
    } finally {
      isSubmittingRef.current = false;
      setGenerating(false);
    }
  };

  const runCustomCore = async (paramsOverride?: Record<string, any>) => {
    if (!selected) return;
    isSubmittingRef.current = true;
    setGenerating(true);
    try {
      const params = paramsOverride || buildFinalParams();
      await customTemplatesApi.render(selected.id, params, [], selected.title);
    } catch (e: any) {
      alert(e.message ?? "Ошибка");
    } finally {
      isSubmittingRef.current = false;
      setGenerating(false);
    }
  };

  const runBatchCore = async () => {
    if (!selected || !batchFile) return;
    isSubmittingRef.current = true;
    setBatchGenerating(true);
    try {
      await batchApi.generateBatch(selected.id, batchFile, selected.title);
      closeForm();
    } catch (e: any) {
      alert(e.message ?? "Ошибка генерации");
    } finally {
      isSubmittingRef.current = false;
      setBatchGenerating(false);
    }
  };

  const runPending = async (paramsOverride?: Record<string, any>) => {
    if (pendingAction === "generate") await runGenerateCore(paramsOverride);
    else if (pendingAction === "generateCustom") await runCustomCore(paramsOverride);
    else if (pendingAction === "generateBatch") {
      setUseBatch(true); // Включаем галочку только после успешной авторизации
      await runBatchCore();
    }
    setPendingAction(null);
  };

  // ─── Обёртки по клику ───
  const onGenerate = async () => {
    if (!selected || generating) return;
    trackOnce("document_generate_click");
    if (!(await validateForm())) return;
    if (!localStorage.getItem("token") || localStorage.getItem("token") === "guest-mock" || localStorage.getItem("isGuest") === "true") {
      setPendingAction("generate");
      setShowEmailPanel(true);
      return;
    }
    await runGenerateCore();
  };

  const onGenerateCustom = async () => {
    if (!selected || generating) return;
    trackOnce("document_generate_custom_click");
    if (!(await validateForm())) return;
    if (!localStorage.getItem("token") || localStorage.getItem("token") === "guest-mock" || localStorage.getItem("isGuest") === "true") {
      setPendingAction("generateCustom");
      setShowEmailPanel(true);
      return;
    }
    await runCustomCore();
  };

  const handleAttachEmail = async () => {
    if (isRegistering || isSubmittingRef.current) return;
    if (emailMode === "login") return; // В режиме входа работает только кнопка "Войти"
    if (!guestEmail.includes("@")) {
      setEmailError(true);
      return;
    }
    trackOnce("document_attach_email_click");
    isSubmittingRef.current = true;
    setIsRegistering(true);
    try {
      const guestData = {
        startDate: new Date().toISOString().slice(0, 10),
        employees: [{ name: "Сотрудник 1", startTime: "09:00", endTime: "18:00", cycle: "2/2" }]
      };
      const res: any = await api.post("/auth/quick-register", {
        email: guestEmail.trim().toLowerCase(),
        name: "Владелец",
        guestData,
      });
      const data = res?.data ?? res;
      const tk = data?.token;
      if (!tk) throw new Error("Ошибка регистрации");

      localStorage.setItem("token", tk);
      localStorage.setItem("user", JSON.stringify(data.user));
      localStorage.removeItem("isGuest");
      localStorage.removeItem("guestEmailAttached");
      localStorage.removeItem("guest_db");
      localStorage.removeItem("guest_workspace");
      localStorage.removeItem("activeLocationId");

      // Загружаем актуальную организацию, чтобы избежать ошибки "Не заполнено обязательное поле: orgName"
      const newOrg = await organizationApi.get().catch(() => null);
      if (newOrg) setOrg(newOrg);

      const updatedParams = { ...formValues };
      if (newOrg?.name) updatedParams.orgName = newOrg.name;
      if (newOrg?.city) updatedParams.city = newOrg.city;
      if (newOrg?.directorName || data.user?.name) updatedParams.directorName = newOrg?.directorName || data.user?.name;
      if (newOrg?.inn) updatedParams.orgInn = newOrg.inn;
      if (newOrg?.legalAddress) updatedParams.orgAddress = newOrg.legalAddress;

      setShowEmailPanel(false);
      await runPending(updatedParams);
    } catch (e: any) {
      const err = e.response?.data?.error ?? "";
      if (e.response?.status === 409 || String(err).includes("занят") || String(err).includes("зарегистрирован")) {
        setEmailError(false);
        setEmailMode("login");
      } else {
        setEmailError(true);
        await alertDialog(err || "Ошибка регистрации", { title: "Ошибка", variant: "error" });
      }
    } finally {
      isSubmittingRef.current = false;
      setIsRegistering(false);
    }
  };

  const handleLogin = async () => {
    if (isRegistering || isSubmittingRef.current) return;
    trackEvent("document_login_click");
    isSubmittingRef.current = true;
    setIsRegistering(true);
    try {
      const res: any = await api.post("/auth/login", {
        email: guestEmail.trim().toLowerCase(),
        password: loginPassword.trim(),
      });
      const data = res?.data ?? res;
      const tk = data?.token ?? data?.accessToken;
      if (!tk || data?.error) {
        setLoginError(true);
        return;
      }
      localStorage.setItem("token", tk);
      if (data?.user) localStorage.setItem("user", JSON.stringify(data.user));
      localStorage.removeItem("activeLocationId");
      localStorage.removeItem("isGuest");
      localStorage.removeItem("guestEmailAttached");
      localStorage.removeItem("guest_db");
      
      // Сбрасываем гостевой адаптер, чтобы запросы пошли на реальный бэкенд
      api.defaults.adapter = undefined;

      // Загружаем актуальную организацию, чтобы избежать ошибки "Не заполнено обязательное поле: orgName"
      const newOrg = await organizationApi.get().catch(() => null);
      if (newOrg) setOrg(newOrg);

      const updatedParams = { ...formValues };
      if (newOrg?.name) updatedParams.orgName = newOrg.name;
      if (newOrg?.city) updatedParams.city = newOrg.city;
      if (newOrg?.directorName || data.user?.name) updatedParams.directorName = newOrg?.directorName || data.user?.name;
      if (newOrg?.inn) updatedParams.orgInn = newOrg.inn;
      if (newOrg?.legalAddress) updatedParams.orgAddress = newOrg.legalAddress;

      setShowEmailPanel(false);
      await runPending(updatedParams);
    } catch (e: any) {
      const err = e.response?.data?.error ?? "";
      if (e.response?.status === 401 || String(err).includes("Неверный")) {
        setLoginError(true);
      } else {
        alert(err || "Ошибка входа");
      }
    } finally {
      isSubmittingRef.current = false;
      setIsRegistering(false);
    }
  };

  const handleResetPassword = async () => {
    setResetting(true);
    try {
      const base = import.meta.env.VITE_API_URL ?? "http://localhost:3001/api";
      const res = await fetch(`${base}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: guestEmail.trim().toLowerCase() }),
      });
      const data = await res.json().catch(() => null);
      if (data?.mailSent === false) {
        alert("Не удалось отправить письмо.");
        return;
      }
      setSentNote(true);
      setLoginPassword("");
      setLoginError(false);
    } catch (e: any) {
      alert("Ошибка отправки пароля: " + (e?.message ?? e));
    } finally {
      setResetting(false);
    }
  };

  const onDownload = async (id: string, title: string) => {
    try {
      await documentsApi.download(id, `${title}.docx`);
    } catch (e: any) {
      alert(e.message ?? "Ошибка скачивания");
    }
  };

  const onRemove = async (id: string, title: string) => {
    if (!confirm(`Удалить «${title}» из истории?`)) return;
    try {
      await remove(id);
    } catch (e: any) {
      alert(e.response?.data?.error ?? "Ошибка удаления");
    }
  };

  // ─── Свой шаблон ────────────────────────────────────
  const onDownloadSample = async () => {
    if (!selected) return;
    
    if (isGuestUser) {
      const text = "Это пример шаблона документа. Отредактируйте его в Word и загрузите обратно.";
      const blob = new Blob([text], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Образец - ${selected.title}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      return;
    }

    try {
      await customTemplatesApi.downloadSample(selected.id, selected.title);
    } catch (e: any) {
      alert(e.message ?? "Ошибка");
    }
  };

  const onUploadTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selected) return;

    if (!file.name.toLowerCase().endsWith(".docx")) {
      alert("Загрузите файл в формате .docx");
      e.target.value = "";
      return;
    }

    if (isGuestUser) {
      setCustomExists(true);
      setCustomFileName(file.name);
      setUseCustom(true);
      alertDialog("Файл успешно загружен (в демо-режиме он сохраняется только в браузере).", { title: "Успешно", variant: "success" });
      e.target.value = "";
      return;
    }

    setUploading(true);
    try {
      await customTemplatesApi.upload(selected.id, file);
      setCustomExists(true);
      setCustomFileName(file.name);
      setUseCustom(true);
    } catch (err: any) {
      alert(err.message ?? "Ошибка загрузки");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const onDeleteCustom = async () => {
    if (!selected) return;
    if (!confirm("Удалить свой шаблон?")) return;
    
    if (isGuestUser) {
      setCustomExists(false);
      setCustomFileName(null);
      setUseCustom(false);
      return;
    }

    try {
      await customTemplatesApi.remove(selected.id);
      setCustomExists(false);
      setCustomFileName(null);
      setUseCustom(false);
    } catch (e: any) {
      alert(e.message ?? "Ошибка");
    }
  };

  // ─── Превью ─────────────────────────────────────────
    const onPreview = async () => {
    if (!selected || previewing || generating || isSubmittingRef.current) return;

    const params = buildFinalParams();

    for (const f of selected.fields) {
      if (
        f.required &&
        !HIDDEN_FIELDS.includes(f.name) &&
        f.type !== "employee_multi_select" &&
        !String(params[f.name] ?? "").trim()
      ) {
        await alertDialog(`Заполните поле: ${f.label}`, { title: "Ошибка", variant: "error" });
        return;
      }
    }

    if (isGuestUser) {
      isSubmittingRef.current = true;
      setPreviewing(true);
      try {
        const blob = await generateDemoDocxBlob(selected.id, params);
        setPreviewBlob(blob);
        setPreviewName(selected.title);
      } catch (e: any) {
        alert("Ошибка генерации превью: " + e.message);
      } finally {
        isSubmittingRef.current = false;
        setPreviewing(false);
      }
      return;
    }

    isSubmittingRef.current = true;
    setPreviewing(true);
    try {
      let blob: Blob;
      if (useCustom) {
        blob = await customTemplatesApi.preview(selected.id, params, []);
      } else {
        blob = await documentsApi.preview(selected.id, params);
      }
      setPreviewBlob(blob);
      setPreviewName(selected.title);
    } catch (e: any) {
      alert(e.message ?? "Ошибка превью");
    } finally {
      isSubmittingRef.current = false;
      setPreviewing(false);
    }
  };;

  // ─── Массовая генерация ─────────────────────────────
  const onDownloadExcelTemplate = async () => {
    if (!selected) return;
    try {
      await batchApi.downloadTemplate(selected.id, selected.title);
    } catch (e: any) {
      alert(e.message ?? "Ошибка скачивания шаблона");
    }
  };

  const onUploadBatchFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      alert("Загрузите файл в формате .xlsx");
      e.target.value = "";
      return;
    }
    setBatchFile(file);
  };

  const onGenerateBatch = async () => {
    if (!selected || !batchFile || batchGenerating) return;
    trackOnce("document_generate_batch_click");

    if (!localStorage.getItem("token") || localStorage.getItem("token") === "guest-mock" || localStorage.getItem("isGuest") === "true") {
      setPendingAction("generateBatch");
      setShowEmailPanel(true);
      return;
    }

    await runBatchCore();
  };

  const byCategory = templates.reduce<Record<string, DocumentType[]>>(
    (acc, t) => {
      if (!t || !t.id) return acc;
      const cat = t.category || "Прочее";
      if (!acc[cat]) acc[cat] = [];
      acc[cat].push(t);
      return acc;
    },
    {}
  );

  const emailPanelContent = (
    <div className="absolute bottom-full left-0 mb-2 w-80 bg-white border border-slate-200 shadow-xl rounded-xl p-4 z-[100] animate-fade-in text-left">
      <button onClick={() => setShowEmailPanel(false)} className="absolute top-3 right-3 text-slate-400 hover:text-slate-700">
        <X className="w-4 h-4" />
      </button>
      <h3 className="font-semibold text-slate-900 mb-1">Сгенерировать документ</h3>
      <p className="text-xs text-slate-500 mb-3">Укажите почту — сгенерируем документ и сохраним его в истории.</p>

      {emailMode === "login" && (
        <div className="mb-3 p-3 bg-amber-50 border border-amber-200 rounded-lg">
          <p className="text-xs text-amber-900 mb-2">Эта почта уже зарегистрирована. Введите пароль.</p>
          {sentNote && <p className="text-xs text-emerald-700 mb-2">Пароль выслан на почту.</p>}
          {loginError && (
            <p className="text-xs text-rose-600 mb-2">
              Пароль неверный.{" "}
              <button type="button" onClick={handleResetPassword} disabled={resetting} className="underline font-semibold">
                {resetting ? "Отправляем..." : "Восстановить"}
              </button>
            </p>
          )}
          <div className="flex gap-2">
            <input
              type="password"
              value={loginPassword}
              onChange={(e) => { setLoginPassword(e.target.value); setLoginError(false); }}
              placeholder="Пароль"
              className="!py-1.5 !px-3 !text-sm flex-1 min-w-0"
            />
            <button onClick={handleLogin} disabled={isRegistering} className="w-[84px] shrink-0 px-2 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 disabled:opacity-50 flex flex-col items-center justify-center leading-tight text-center">
              {isRegistering ? <Loader2 className="w-4 h-4 animate-spin" /> : "Войти"}
            </button>
          </div>
        </div>
      )}

      {emailMode === "input" && (
        <div>
          <div className="flex items-center gap-2">
            <input
              type="email"
              value={guestEmail}
              onChange={(e) => { setGuestEmail(e.target.value); setEmailError(false); }}
              placeholder="Ваша почта"
              className={`!py-1.5 !px-3 !text-sm flex-1 min-w-0 rounded-lg border ${emailError ? "!border-red-500" : "border-slate-300"}`}
            />
            <button onClick={handleAttachEmail} disabled={isRegistering} className="w-[110px] shrink-0 px-2 py-1.5 rounded-lg bg-brand-600 text-white text-[11px] font-medium hover:bg-brand-700 disabled:opacity-50 flex flex-col items-center justify-center leading-tight text-center">
              {isRegistering ? <Loader2 className="w-4 h-4 animate-spin" /> : <><span>Сгенерировать</span><span>документ</span></>}
            </button>
          </div>
          <p className="text-[10px] text-slate-400 mt-2 leading-tight">Создадим аккаунт и пришлём пароль на почту.</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <NavBar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {/* ⚠️ ЮРИДИЧЕСКИЙ ДИСКЛЕЙМЕР */}
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 flex items-start gap-3 shadow-sm animate-fade-in">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900 leading-relaxed">
            <b>Внимание:</b> Шаблоны документов предоставляются исключительно в справочных целях и не имеют юридической силы. 
            Перед использованием проверьте документ на соответствие актуальному законодательству РФ и при необходимости проконсультируйтесь со специалистом.
          </div>
        </div>

        {!selected ? (
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-slate-900">Документы</h1>
            <p className="text-sm text-slate-500 mt-1">
              Готовые шаблоны документов по охране труда — заполните форму и
              скачайте в DOCX
            </p>
          </div>
        ) : (
          <button
            onClick={closeForm}
            className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 transition-colors mb-6"
          >
            <ChevronLeft className="w-4 h-4" />К каталогу документов
          </button>
        )}

        {loading && <p className="text-slate-500 text-sm">Загрузка...</p>}
        {error && <p className="text-red-500 text-sm">{error}</p>}

        {/* ═══ КАТАЛОГ ═══ */}
        {!selected && (
          <>
            {Object.entries(byCategory).map(([category, docs]) => {
              const isCategoryLocked = false; // Разблокировано для всех
              const CategoryIcon = getCategoryIcon(category);
              return (
                <div key={category} className="mb-8">
                  <div className="flex items-center gap-2 mb-4">
                    <CategoryIcon className="w-4 h-4 text-slate-400" />
                    <h2 className="font-semibold text-slate-900">
                      {category}
                    </h2>
                    <span className="text-xs text-slate-400">
                      {docs.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {docs.filter((t) => t && t.id).map((t) => {
                      const meta = getDocMeta(t.id);
                      const Icon = meta.icon;
                      return (
                        <button
                          key={t.id}
                          onClick={() => openForm(t)}
                          className={`group bg-white rounded-2xl border border-slate-200 shadow-sm p-5 text-left transition-all animate-fade-in ${isCategoryLocked ? "opacity-70 grayscale cursor-pointer hover:border-amber-300" : "hover:shadow-md hover:border-slate-300"}`}
                        >
                          <div className="flex items-start gap-4 mb-3">
                            <div
                              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${meta.bg} ${meta.text}`}
                            >
                              <Icon className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-slate-900 leading-snug mb-1">
                                {t.title}
                              </div>
                              <p className="text-xs text-slate-500 line-clamp-2">
                                {t.description}
                              </p>
                            </div>
                          </div>
                          {isCategoryLocked ? (
                            <div className="flex items-center gap-1 text-xs font-medium text-amber-600 pt-2 border-t border-slate-100">
                              <Lock className="w-3.5 h-3.5" />
                              Доступно только для Pro
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 text-xs font-medium text-brand-600 group-hover:text-brand-700 pt-2 border-t border-slate-100">
                              <Sparkles className="w-3.5 h-3.5" />
                              Заполнить и скачать
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {generated.length > 0 && (
              <div className="mt-10">
                <div className="flex items-center gap-2 mb-4">
                  <FileText className="w-4 h-4 text-slate-400" />
                  <h2 className="font-semibold text-slate-900">
                    История документов
                  </h2>
                  <span className="text-xs text-slate-400">
                    {generated.length}
                  </span>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-left">
                      <tr>
                        <th className="px-5 py-3.5 font-medium text-slate-600 text-xs uppercase tracking-wide">
                          Название
                        </th>
                        <th className="px-5 py-3.5 font-medium text-slate-600 text-xs uppercase tracking-wide">
                          Создан
                        </th>
                        <th className="px-5 py-3.5"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {generated.filter((d) => d && d.id).map((d) => {
                        const meta = getDocMeta(d.type);
                        const Icon = meta.icon;
                        return (
                          <tr
                            key={d.id}
                            className="border-b border-slate-100 last:border-0 hover:bg-slate-50/50 transition-colors"
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                <div
                                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.bg} ${meta.text}`}
                                >
                                  <Icon className="w-4 h-4" />
                                </div>
                                <span className="font-medium text-slate-900">
                                  {d.title}
                                </span>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 text-slate-500 text-xs">
                              {formatDateTime(d.createdAt)}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  onClick={() => onDownload(d.id, d.title)}
                                  className="inline-flex items-center gap-1.5 text-brand-600 hover:text-brand-700 hover:bg-brand-50 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Скачать
                                </button>
                                <button
                                  onClick={() => onRemove(d.id, d.title)}
                                  className="text-slate-400 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition-colors"
                                  title="Удалить из истории"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {/* ═══ ФОРМА ═══ */}
        {selected && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 animate-fade-in">
            {/* Заголовок */}
            <div className="flex items-start gap-4 mb-6 pb-6 border-b border-slate-100">
              {(() => {
                const meta = getDocMeta(selected.id);
                const Icon = meta.icon;
                return (
                  <div
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${meta.bg} ${meta.text}`}
                  >
                    <Icon className="w-7 h-7" />
                  </div>
                );
              })()}
              <div>
                <h2 className="text-xl font-semibold text-slate-900">
                  {selected.title}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  {selected.description}
                </p>
              </div>
            </div>

            {/* Предупреждение для ПДн */}
            {selected.notStored && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-6 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-800">
                  <b>Документ содержит персональные данные.</b> В истории не
                  сохраняется. Можно сгенерировать один документ вручную или
                  загрузить Excel с данными нескольких сотрудников.
                </div>
              </div>
            )}

            {/* ─── Массовая генерация из Excel ─── */}
            {selected.notStored && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4 relative">

                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="use-batch"
                    checked={useBatch}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      if (isGuestUser && checked) {
                        setPendingAction("generateBatch");
                        setShowEmailPanel(true);
                        // Прокручиваем к кнопкам, чтобы пользователь увидел панель ввода почты
                        setTimeout(() => {
                          document.getElementById("doc-action-buttons")?.scrollIntoView({ behavior: "smooth", block: "center" });
                        }, 100);
                        return; // Не ставим галочку, пока гость не авторизуется
                      }
                      setUseBatch(checked);
                      if (!checked) {
                        setBatchFile(null);
                      }
                    }}
                    className="!w-4 !h-4 mt-1 !p-0 cursor-pointer"
                  />
                  <div className="flex-1">
                    <label
                      htmlFor="use-batch"
                      className="font-medium text-sm text-slate-900 cursor-pointer select-none"
                    >
                      Массовая генерация из Excel
                    </label>
                    <p className="text-xs text-slate-600 mt-1">
                      Скачайте шаблон Excel, заполните по одной строке на
                      каждого сотрудника, загрузите обратно — получите ZIP с
                      готовыми документами.
                    </p>

                    <div className="flex flex-wrap gap-2 mt-3 items-center">
                      <button
                        type="button"
                        onClick={onDownloadExcelTemplate}
                        disabled={!useBatch}
                        className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-colors border ${
                          useBatch
                            ? "bg-white border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                            : "bg-slate-100 border-slate-100 text-slate-400 cursor-not-allowed"
                        }`}
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Скачать шаблон Excel
                      </button>

                      <label
                        className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-colors border ${
                          useBatch
                            ? "bg-white border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                            : "bg-slate-100 border-slate-100 text-slate-400 cursor-not-allowed"
                        }`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {batchFile ? "Заменить файл" : "Загрузить Excel"}
                        <input
                          type="file"
                          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                          onChange={onUploadBatchFile}
                          className="hidden"
                          disabled={!useBatch}
                        />
                      </label>

                      {batchFile && useBatch && (
                        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700">
                          <Check className="w-3.5 h-3.5" />
                          {batchFile.name}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ─── Форма полей (скрывается при массовой генерации) ─── */}
            {!useBatch && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                {selected.fields
                  .filter((f) => !HIDDEN_FIELDS.includes(f.name))
                  .map((f) => {
                    const isFullWidth =
                      f.type === "textarea" ||
                      f.type === "employee_multi_select" ||
                      (f.type === "text" && f.name === "description");
                    return (
                      <div
                        key={f.name}
                        className={isFullWidth ? "md:col-span-2" : ""}
                      >
                        <label className="block text-sm font-medium text-slate-700 mb-1.5">
                          {f.label}
                          {f.required && (
                            <span className="text-red-500 ml-1">*</span>
                          )}
                        </label>

                        {f.type === "textarea" ? (
                          <textarea
                            value={formValues[f.name] ?? ""}
                            onChange={(e) =>
                              setFormValues((v) => ({
                                ...v,
                                [f.name]: e.target.value,
                              }))
                            }
                            placeholder={f.placeholder}
                            rows={5}
                            className="w-full font-mono text-xs"
                          />
                        ) : f.type === "employee_select" ? (
                          <select
                            value={formValues[f.name] ?? ""}
                            onChange={(e) => {
                              const employeeName = e.target.value;
                              const employee = colleagues.find(
                                (c) => c.name === employeeName
                              );

                              setFormValues((v) => {
                                const updated = {
                                  ...v,
                                  [f.name]: employeeName,
                                };

                                if (employee?.position) {
                                  const positionFields = [
                                    "responsiblePosition",
                                    "position",
                                    "employeePosition",
                                    "personPosition",
                                  ];
                                  for (const pf of positionFields) {
                                    if (
                                      selected?.fields.some(
                                        (field) => field.name === pf
                                      )
                                    ) {
                                      updated[pf] = employee.position;
                                    }
                                  }
                                }

                                return updated;
                              });
                            }}
                            className="w-full"
                          >
                            <option value="">— Выберите сотрудника —</option>
                            {colleagues.map((c) => (
                              <option key={c.id} value={c.name}>
                                {c.name}
                                {c.position ? ` — ${c.position}` : ""}
                              </option>
                            ))}
                          </select>
                        ) : f.type === "employee_multi_select" ? (
                          <div className="border border-slate-200 rounded-xl">
                            <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50/50 rounded-t-xl flex-wrap">
                              <button
                                type="button"
                                onClick={() =>
                                  setMultiSelectValues((v) => ({
                                    ...v,
                                    [f.name]: colleagues.map((c) => c.id),
                                  }))
                                }
                                className="text-xs font-medium text-brand-600 hover:text-brand-700 hover:bg-brand-50 px-2.5 py-1 rounded-lg transition-colors"
                              >
                                Выбрать всех
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setMultiSelectValues((v) => ({
                                    ...v,
                                    [f.name]: [],
                                  }))
                                }
                                className="text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-100 px-2.5 py-1 rounded-lg transition-colors"
                              >
                                Сбросить
                              </button>
                              <span className="ml-auto text-xs text-slate-500">
                                Выбрано:{" "}
                                <b>{multiSelectValues[f.name]?.length ?? 0}</b>{" "}
                                из {colleagues.length}
                              </span>
                            </div>
                            <div className="max-h-64 overflow-y-auto p-2">
                              {colleagues.length === 0 && (
                                <div className="text-xs text-slate-400 text-center py-3">
                                  Нет сотрудников
                                </div>
                              )}
                              {colleagues.map((c) => {
                                const checked =
                                  multiSelectValues[f.name]?.includes(c.id) ??
                                  false;
                                return (
                                  <label
                                    key={c.id}
                                    className={`flex items-center gap-2.5 p-2 rounded-lg cursor-pointer transition-colors ${
                                      checked
                                        ? "bg-brand-50/40"
                                        : "hover:bg-slate-50"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        setMultiSelectValues((v) => {
                                          const current = v[f.name] ?? [];
                                          const updated = e.target.checked
                                            ? [...current, c.id]
                                            : current.filter(
                                                (id) => id !== c.id
                                              );
                                          return { ...v, [f.name]: updated };
                                        });
                                      }}
                                      className="!w-4 !h-4 !p-0"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="text-sm font-medium text-slate-900 truncate">
                                        {c.name}
                                      </div>
                                      <div className="text-xs text-slate-500 truncate">
                                        {c.position
                                          ? `${c.position} · `
                                          : ""}
                                        {c.email}
                                      </div>
                                    </div>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <input
                            type={f.type === "date" ? "date" : "text"}
                            value={formValues[f.name] ?? ""}
                            onChange={(e) =>
                              setFormValues((v) => ({
                                ...v,
                                [f.name]: e.target.value,
                              }))
                            }
                            placeholder={f.placeholder}
                          />
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

            {/* ─── Свой шаблон — виден всегда, кнопки активны при useCustom ─── */}
            <div className="bg-slate-50 rounded-xl p-4 mb-4 border border-slate-200">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  id="use-custom"
                  checked={useCustom}
                  onChange={(e) => {
                    if (isGuestUser) {
                      // В демо-режиме не даем включить галочку, показываем окно регистрации
                      setShowEmailPanel(true);
                    } else {
                      setUseCustom(e.target.checked);
                    }
                  }}
                  className="!w-4 !h-4 mt-1 !p-0 cursor-pointer"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <label
                      htmlFor="use-custom"
                      className="font-medium text-sm text-slate-900 cursor-pointer select-none"
                    >
                      Свой шаблон документа
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        if (isGuestUser) {
                          await alertDialog(
                            "1. Поставьте галочку «Свой шаблон документа»\n2. Скачайте образец\n3. Отредактируйте его в Word (можно использовать плейсхолдеры вида {Организация}, {ФИО})\n4. Загрузите файл обратно",
                            { title: "Как работает свой шаблон", variant: "default" }
                          );
                        } else {
                          window.open("/help", "_blank");
                        }
                      }}
                      className="inline-flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700 hover:underline"
                    >
                      <HelpCircle className="w-3 h-3" />
                      Как это работает?
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {useCustom
                      ? "Скачайте образец, отредактируйте в Word, загрузите обратно. Плейсхолдеры вида {Организация} подставятся автоматически."
                      : "Поставьте галочку, чтобы скачать образец и загрузить свой .docx."}
                  </p>

                  <div className="flex flex-wrap gap-2 mt-3">
                    <button
                      type="button"
                      onClick={onDownloadSample}
                      disabled={!useCustom}
                      className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-colors border ${
                        useCustom
                          ? "bg-white border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                          : "bg-slate-100 border-slate-100 text-slate-400 cursor-not-allowed"
                      }`}
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      Скачать образец
                    </button>

                    <label
                      className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-colors border ${
                        useCustom
                          ? "bg-white border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                          : "bg-slate-100 border-slate-100 text-slate-400 cursor-not-allowed"
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {uploading
                        ? "Загрузка..."
                        : customExists
                        ? "Заменить файл"
                        : "Загрузить .docx"}
                      <input
                        type="file"
                        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        onChange={onUploadTemplate}
                        className="hidden"
                        disabled={!useCustom || uploading}
                      />
                    </label>

                    {customExists && (
                      <button
                        type="button"
                        onClick={onDeleteCustom}
                        disabled={!useCustom}
                        className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-colors ${
                          useCustom
                            ? "text-red-600 hover:bg-red-50 cursor-pointer"
                            : "text-slate-400 cursor-not-allowed"
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Удалить шаблон
                      </button>
                    )}
                  </div>

                  {customExists && (
                    <div className="mt-2 text-xs text-emerald-700 inline-flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      Загружен шаблон: {customFileName ?? "свой файл"}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ─── Кнопки ─── */}
            <div id="doc-action-buttons" className="relative flex items-center gap-3 pt-4 border-t border-slate-100 flex-wrap">
              {showEmailPanel && emailPanelContent}

              {useBatch ? (
                <button
                  onClick={onGenerateBatch}
                  disabled={!batchFile || batchGenerating}
                  className="inline-flex items-center gap-2 bg-brand-600 text-white px-5 py-2.5 rounded-xl hover:bg-brand-700 disabled:opacity-50 text-sm font-medium shadow-sm hover:shadow transition-all"
                >
                  <Package className="w-4 h-4" />
                  {batchGenerating
                    ? "Генерация..."
                    : useCustom
                    ? "Сгенерировать пакет по своему шаблону (ZIP)"
                    : "Сгенерировать пакет документов (ZIP)"}
                </button>
              ) : (
                <>
                  <button
                    onClick={useCustom ? onGenerateCustom : onGenerate}
                    disabled={generating || previewing}
                    className="inline-flex items-center gap-2 bg-brand-600 text-white px-5 py-2.5 rounded-xl hover:bg-brand-700 disabled:opacity-50 text-sm font-medium shadow-sm hover:shadow transition-all"
                  >
                    {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    {generating
                      ? "Генерация..."
                      : useCustom
                      ? "Сгенерировать по своему шаблону"
                      : selected.notStored
                      ? "Скачать без сохранения в истории"
                      : "Сгенерировать DOCX"}
                  </button>

                  <button
                    onClick={onPreview}
                    disabled={generating || previewing}
                    className="inline-flex items-center gap-2 bg-white border border-slate-200 text-slate-700 px-4 py-2.5 rounded-xl hover:bg-slate-50 disabled:opacity-50 text-sm font-medium transition-all"
                  >
                    <Eye className="w-4 h-4" />
                    {previewing ? "Загрузка..." : "Показать превью"}
                  </button>
                </>
              )}

              <button
                onClick={closeForm}
                className="px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 text-sm font-medium transition-colors ml-auto"
              >
                Отмена
              </button>
            </div>

            <p className="text-xs text-slate-400 mt-4">
              {useBatch
                ? useCustom
                  ? "Документы будут сгенерированы по вашему шаблону. Данные подставятся из Excel."
                  : "Результат — ZIP-архив с документами для каждого сотрудника (по стандартному шаблону)."
                : selected.notStored
                ? "Этот документ не сохраняется в истории из-за содержания персональных данных."
                : "После генерации документ сохранится в истории — вы сможете скачать его повторно в любой момент."}
            </p>
          </div>
        )}
      </main>

      {lockedModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-fade-in" onClick={() => setLockedModalOpen(false)}>
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-sm w-full p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <Lock className="w-8 h-8 text-amber-600" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">Документ заблокирован</h3>
            <p className="text-slate-500 mb-6 text-sm">
              Создание документов в этой категории доступно только на тарифе <b>Pro</b>.
            </p>
            <button
              onClick={() => navigate("/wallet?trial=true")}
              className="w-full bg-amber-600 text-white py-3 rounded-xl font-bold hover:bg-amber-700 shadow-sm transition-all flex items-center justify-center gap-2 mb-2"
            >
              <Sparkles className="w-5 h-5" /> Разблокировать Pro на 14 дней
            </button>
            <button
              onClick={() => setLockedModalOpen(false)}
              className="w-full py-2 text-sm text-slate-500 hover:text-slate-900 font-medium"
            >
              Закрыть
            </button>
          </div>
        </div>
      )}

      {previewBlob && (
        <DocxPreviewModal
          blob={previewBlob}
          fileName={previewName}
          isDemo={isGuestUser}
          onClose={() => {
            setPreviewBlob(null);
            setPreviewName("");
          }}
        />
      )}
    {demoPreviewData && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in" onClick={() => setDemoPreviewData(null)}>
          <div className="bg-white rounded-lg shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
            {/* Шапка модалки */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="font-semibold text-slate-900">Предпросмотр документа</h3>
              <button onClick={() => setDemoPreviewData(null)} className="text-slate-400 hover:text-slate-700 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            {/* "Бумага" A4 */}
            <div className="flex-1 overflow-y-auto bg-slate-200 p-8 flex justify-center">
              <div className="bg-white shadow-md w-full max-w-[210mm] min-h-[297mm] p-10 sm:p-12">
                {demoPreviewData.content}
              </div>
            </div>
            {/* Футер модалки */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button onClick={() => setDemoPreviewData(null)} className="px-6 py-2 bg-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-300 transition-colors">
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}
    </div>

        );
}