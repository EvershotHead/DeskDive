import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Brain,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Layers,
  Loader2,
  Mic,
  MousePointerClick,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Pencil,
  Lock,
  Link2,
} from "lucide-react";
import { api } from "../api";
import { friendlyError, roleName, useI18n } from "../i18n";
import { useApp } from "../context/AppContext";
import {
  ConfirmDialog,
  Modal,
  PageHeader,
  Select,
  Toggle,
  ToneBadge,
  useToast,
} from "../components/Primitives";
import type { ProbeResult, ProviderConfig, RoleRoute } from "../types";

type RoleKey = "brain" | "speech" | "decide" | "motor" | "verify";
const ROLES: RoleKey[] = ["brain", "speech", "decide", "motor", "verify"];

const ROLE_ICONS: Record<RoleKey, any> = {
  brain: Brain,
  speech: Mic,
  decide: ShieldCheck,
  motor: MousePointerClick,
  verify: CheckCircle2,
};

interface Preset {
  id: string;
  title: string;
  badge: string;
  desc: string;
  name: string;
  kind: string;
  model: string;
  endpoint: string;
  liveVoice?: boolean;
  region?: "beijing" | "singapore";
  color: string;
  modelHint?: string;
}

const PRESETS: Preset[] = [
  {
    id: "deepseek",
    title: "DeepSeek",
    badge: "深度求索",
    desc: "国产高性价比推理模型，文本指令控制首选",
    name: "deepseek",
    kind: "deepseek-chat",
    model: "deepseek-chat",
    endpoint: "https://api.deepseek.com",
    color: "#4D6BFE",
    modelHint: "deepseek-chat / deepseek-reasoner",
  },
  {
    id: "gemini-live",
    title: "Gemini Live",
    badge: "实时语音+画面",
    desc: "实时语音对话配合屏幕画面流，免按键唤醒体验",
    name: "live",
    kind: "gemini-live",
    model: "gemini-4-live",
    endpoint: "",
    liveVoice: true,
    color: "#4285F4",
  },
  {
    id: "qwen-omni",
    title: "通义千问 Omni",
    badge: "阿里云百炼",
    desc: "Qwen Omni Realtime 实时多模态语音与视觉",
    name: "qwen",
    kind: "qwen-omni-realtime",
    model: "qwen3.8-omni-flash-realtime",
    endpoint: "",
    liveVoice: true,
    region: "beijing",
    color: "#7C3AED",
  },
  {
    id: "gemini-http",
    title: "Gemini API",
    badge: "Google",
    desc: "Gemini HTTP 视觉对话接口",
    name: "gemini",
    kind: "gemini-http",
    model: "gemini-2.5-flash",
    endpoint: "",
    color: "#0EA5E9",
  },
  {
    id: "kimi",
    title: "Kimi 月之暗面",
    badge: "Moonshot",
    desc: "Moonshot OpenAI 兼容接口，支持视觉模型",
    name: "kimi",
    kind: "openai-compat",
    model: "kimi-latest",
    endpoint: "https://api.moonshot.cn/v1",
    color: "#111827",
  },
  {
    id: "zhipu",
    title: "智谱 GLM-4V",
    badge: "智谱清言",
    desc: "GLM 视觉理解模型，支持桌面画面识别",
    name: "zhipu",
    kind: "openai-compat",
    model: "glm-4v-flash",
    endpoint: "https://open.bigmodel.cn/api/paas/v4",
    color: "#3B82F6",
    modelHint: "glm-4v-flash / glm-4.5v",
  },
  {
    id: "openai",
    title: "OpenAI",
    badge: "GPT",
    desc: "OpenAI 兼容接口（也可用于 vLLM / OneAPI / OpenRouter）",
    name: "openai",
    kind: "openai-compat",
    model: "gpt-4o",
    endpoint: "https://api.openai.com/v1",
    color: "#10A37F",
  },
  {
    id: "anthropic",
    title: "Claude",
    badge: "Anthropic",
    desc: "Anthropic Messages 原生协议",
    name: "claude",
    kind: "anthropic",
    model: "claude-3-7-sonnet-latest",
    endpoint: "",
    color: "#D97757",
  },
  {
    id: "ollama",
    title: "本地 Ollama",
    badge: "本地免费",
    desc: "本地运行的开源视觉模型，数据完全不出本机、免密钥",
    name: "ollama",
    kind: "ollama",
    model: "qwen2.5vl:7b",
    endpoint: "http://127.0.0.1:11434",
    color: "#64748B",
    modelHint: "运行 ollama list 查看本地已安装模型标签",
  },
  {
    id: "custom",
    title: "自定义兼容接口",
    badge: "OpenAI Compat",
    desc: "任意 OpenAI 兼容端点（火山方舟 / SiliconFlow / LM Studio 等）",
    name: "custom",
    kind: "openai-compat",
    model: "",
    endpoint: "",
    color: "#EE5A36",
  },
];

function isKeylessKind(kind: string, endpoint?: string | null): boolean {
  if (kind.trim() === "ollama") return true;
  if (
    kind.trim() === "openai-compat" &&
    endpoint &&
    (endpoint.includes("127.0.0.1") || endpoint.includes("localhost"))
  ) {
    return true;
  }
  return ["openai-grounding", "vla-msgpack", "systemone", "os_then_vlx"].includes(kind.trim());
}

interface ProviderForm {
  name: string;
  kind: string;
  model: string;
  endpoint: string;
  thinking: string; // "default" | "true" | "false"
  protocol: string;
  region: "beijing" | "singapore";
  workspaceId: string;
  reasoningEffort: string;
  visionMaxEdge: string;
  timeoutSecs: string;
  liveVoice: boolean;
  apiKey: string;
  clearKey: boolean;
}

function formFromProvider(name: string, p?: ProviderConfig, preset?: Preset): ProviderForm {
  return {
    name,
    kind: p?.kind ?? preset?.kind ?? "openai-compat",
    model: p?.model ?? preset?.model ?? "",
    endpoint: p?.endpoint ?? preset?.endpoint ?? "",
    thinking:
      p?.thinking === true ? "true" : p?.thinking === false ? "false" : "default",
    protocol: p?.protocol ?? "",
    region: p?.region ?? preset?.region ?? "beijing",
    workspaceId: p?.workspace_id ?? "",
    reasoningEffort: p?.reasoning_effort ?? "",
    visionMaxEdge: p?.vision_max_edge ? String(p.vision_max_edge) : "",
    timeoutSecs: p?.timeout_secs ? String(p.timeout_secs) : "",
    liveVoice: preset?.liveVoice ?? (p?.kind === "gemini-live" || p?.kind === "qwen-omni-realtime"),
    apiKey: "",
    clearKey: false,
  };
}

function tomlProvider(f: ProviderForm): ProviderConfig {
  const s = (v: string) => (v.trim() ? v.trim() : null);
  const n = (v: string) => (v.trim() && !Number.isNaN(Number(v)) ? Number(v) : null);
  const cfg: ProviderConfig = {
    kind: f.kind.trim(),
    endpoint: s(f.endpoint),
    model: s(f.model),
    // API key slot assignment is handled atomically by the Rust save_provider command.
    api_key_env: null,
    credential_name: null,
    protocol: s(f.protocol),
    thinking: f.thinking === "default" ? null : f.thinking === "true",
    reasoning_effort: s(f.reasoningEffort),
    vision_max_edge: n(f.visionMaxEdge),
    timeout_secs: n(f.timeoutSecs),
  };
  if (f.kind.trim() === "qwen-omni-realtime") {
    cfg.region = f.region;
    cfg.workspace_id = s(f.workspaceId);
  }
  return cfg;
}

function routeParts(r: RoleRoute | undefined): { provider: string; model: string | null } {
  if (!r) return { provider: "", model: null };
  if (typeof r === "string") return { provider: r, model: null };
  return { provider: r.provider, model: r.model ?? null };
}

export default function ModelsPage() {
  const { configBundle, refreshConfig, setNeedsRestartHint } = useApp();
  const { t, locale } = useI18n();
  const toast = useToast();

  const [tab, setTab] = useState<"routing" | "credentials">("routing");
  const [credentials, setCredentials] = useState<string[]>([]);
  const [probes, setProbes] = useState<
    Record<string, { loading?: boolean; result?: ProbeResult; error?: string }>
  >({});

  const [editorOpen, setEditorOpen] = useState(false);
  const [originalName, setOriginalName] = useState<string | null>(null);
  const [form, setForm] = useState<ProviderForm>(() => formFromProvider("", undefined, PRESETS[0]));
  const [activePreset, setActivePreset] = useState<string>("deepseek");
  const [bindAsBrain, setBindAsBrain] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showFormKey, setShowFormKey] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Quick per-provider key modal
  const [quickKeyName, setQuickKeyName] = useState<string | null>(null);
  const [quickKeyValue, setQuickKeyValue] = useState("");
  const [quickKeyShow, setQuickKeyShow] = useState(false);
  const [quickKeyBusy, setQuickKeyBusy] = useState(false);
  const [clearKeyTarget, setClearKeyTarget] = useState<string | null>(null);
  const [clearKeyBusy, setClearKeyBusy] = useState(false);

  const [modelDrafts, setModelDrafts] = useState<Record<string, string>>({});
  const [bindingRole, setBindingRole] = useState<string | null>(null);

  const cfg = configBundle?.config ?? null;
  const providers = useMemo(() => cfg?.providers ?? {}, [cfg]);
  const routing = cfg?.routing;

  const loadCredentials = useCallback(async () => {
    try {
      const list = await api.listCredentials();
      setCredentials(list);
    } catch {
      // Ignore before store directory is initialized.
    }
  }, []);

  useEffect(() => {
    loadCredentials();
  }, [loadCredentials, configBundle]);

  const hasStoredKey = (p: ProviderConfig): boolean => {
    if (p.credential_name && credentials.includes(p.credential_name)) return true;
    if (p.api_key_env && credentials.includes(p.api_key_env)) return true;
    return false;
  };

  const keyStatus = (p: ProviderConfig): { label: string; tone: string; hasKey: boolean } => {
    const keyless = isKeylessKind(p.kind, p.endpoint);
    const stored = hasStoredKey(p);
    if (stored) return { label: locale === "zh-CN" ? "已设置密钥" : "Key saved", tone: "green", hasKey: true };
    if (keyless) return { label: locale === "zh-CN" ? "免密钥（本地）" : "Keyless (local)", tone: "blue", hasKey: false };
    return { label: locale === "zh-CN" ? "未设置密钥" : "Key missing", tone: "amber", hasKey: false };
  };

  const openAdd = (preset?: Preset) => {
    setOriginalName(null);
    const p = preset ?? PRESETS[0];
    setActivePreset(p.id);
    let nextName = p.name;
    if (providers[nextName]) {
      let i = 2;
      while (providers[`${p.name}_${i}`]) i++;
      nextName = `${p.name}_${i}`;
    }
    setForm(formFromProvider(nextName, undefined, p));
    setBindAsBrain(true);
    setShowFormKey(false);
    setEditorOpen(true);
  };

  const openEdit = (name: string, focusKey = false) => {
    const p = providers[name];
    if (!p) return;
    setOriginalName(name);
    setActivePreset("");
    setForm(formFromProvider(name, p));
    setBindAsBrain(false);
    setShowFormKey(focusKey);
    setEditorOpen(true);
  };

  const choosePreset = (p: Preset) => {
    setActivePreset(p.id);
    let nextName = p.name;
    if (providers[nextName] && nextName !== originalName) {
      let i = 2;
      while (providers[`${p.name}_${i}`]) i++;
      nextName = `${p.name}_${i}`;
    }
    setForm({ ...formFromProvider(nextName, undefined, p), apiKey: form.apiKey, clearKey: false });
    setBindAsBrain(true);
  };

  const saveProvider = async () => {
    const name = form.name.trim();
    if (!name || !/^[A-Za-z0-9_.-]+$/.test(name)) {
      toast.warning(locale === "zh-CN" ? "供应商名称只能包含字母、数字、下划线、连字符或点。" : "Invalid provider name.");
      return;
    }
    if (!form.kind.trim()) {
      toast.warning(locale === "zh-CN" ? "请填写协议类型（kind）。" : "Kind is required.");
      return;
    }
    const needsModel = ["openai-compat", "anthropic", "gemini-http", "ollama", "openai-grounding", "deepseek-chat"].includes(
      form.kind.trim()
    );
    if (needsModel && !form.model.trim()) {
      toast.warning(locale === "zh-CN" ? "该类型模型必须明确填写模型 ID（model）。" : "Model ID is required.");
      return;
    }
    if (form.apiKey.includes("\n") || form.apiKey.includes("\r")) {
      toast.warning(locale === "zh-CN" ? "API 密钥请粘贴单行字符串，不要包含换行。" : "API key must be single-line.");
      return;
    }
    setSaving(true);
    try {
      await api.saveProvider(
        name,
        tomlProvider(form),
        originalName,
        form.apiKey.trim() || null,
        form.clearKey
      );
      if (bindAsBrain) {
        await api.bindRole("brain", name, form.model.trim() || null);
        if (form.liveVoice) {
          await api.bindRole("speech", "passthrough");
        }
      }
      await refreshConfig();
      await loadCredentials();
      setNeedsRestartHint(true);
      toast.success(
        locale === "zh-CN"
          ? `供应商「${name}」已保存${form.apiKey.trim() ? "，API 密钥已独立保存到本机" : ""}${bindAsBrain ? "并设为 Brain 主模型" : ""}。重启守护进程后生效。`
          : "Provider and API key saved."
      );
      setEditorOpen(false);
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setSaving(false);
    }
  };

  const bindRoleNow = async (role: RoleKey, provider: string, model?: string | null) => {
    setBindingRole(role);
    try {
      await api.bindRole(role, provider, model || null);
      await refreshConfig();
      setNeedsRestartHint(true);
      toast.success(
        locale === "zh-CN"
          ? `已更新 ${roleName(role, locale)} 角色绑定（重启守护进程后生效）`
          : "Role binding updated."
      );
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setBindingRole(null);
    }
  };

  const removeProviderNow = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      for (const role of ROLES) {
        const rp = routeParts(routing?.[role]).provider;
        if (rp === deleteTarget) {
          const fallback =
            role === "brain"
              ? "disabled"
              : role === "speech"
              ? "disabled"
              : role === "decide"
              ? "local"
              : role === "motor"
              ? "direct"
              : "os";
          await api.bindRole(role, fallback);
        }
      }
      await api.removeProvider(deleteTarget);
      await refreshConfig();
      await loadCredentials();
      setNeedsRestartHint(true);
      toast.success(locale === "zh-CN" ? "供应商已删除" : "Provider removed");
      setDeleteTarget(null);
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setDeleteBusy(false);
    }
  };

  const testProvider = async (name: string) => {
    setProbes((prev) => ({ ...prev, [name]: { loading: true } }));
    try {
      const result = await api.testProvider(name);
      setProbes((prev) => ({ ...prev, [name]: { result } }));
    } catch (e) {
      setProbes((prev) => ({ ...prev, [name]: { error: friendlyError(e, locale) } }));
    }
  };

  const openQuickKeyModal = (name: string) => {
    setQuickKeyName(name);
    setQuickKeyValue("");
    setQuickKeyShow(false);
  };

  const saveQuickKey = async () => {
    if (!quickKeyName || !quickKeyValue.trim()) return;
    if (quickKeyValue.includes("\n") || quickKeyValue.includes("\r")) {
      toast.warning(locale === "zh-CN" ? "API 密钥请粘贴单行字符串。" : "Single-line key only.");
      return;
    }
    setQuickKeyBusy(true);
    try {
      await api.setProviderApiKey(quickKeyName, quickKeyValue.trim());
      await refreshConfig();
      await loadCredentials();
      setNeedsRestartHint(true);
      toast.success(
        locale === "zh-CN"
          ? `已为「${quickKeyName}」单独保存 API 密钥。若该模型已被守护进程加载，请重启守护进程使其生效。`
          : "API key saved for this provider."
      );
      setQuickKeyName(null);
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setQuickKeyBusy(false);
    }
  };

  const clearProviderKey = async () => {
    if (!clearKeyTarget) return;
    setClearKeyBusy(true);
    try {
      await api.clearProviderApiKey(clearKeyTarget);
      await refreshConfig();
      await loadCredentials();
      setNeedsRestartHint(true);
      toast.success(locale === "zh-CN" ? `已清除「${clearKeyTarget}」的 API 密钥` : "Key cleared");
      setClearKeyTarget(null);
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setClearKeyBusy(false);
    }
  };

  const builtinOptions = (role: RoleKey): Array<{ value: string; label: string }> => {
    const providerOpts = Object.keys(providers).map((name) => ({
      value: name,
      label: `${name}（${providers[name].kind}）`,
    }));
    if (role === "brain") {
      return [
        ...providerOpts,
        { value: "disabled", label: locale === "zh-CN" ? "停用（外部 MCP 调用）" : "Disabled (MCP only)" },
      ];
    }
    if (role === "speech") {
      return [
        { value: "disabled", label: locale === "zh-CN" ? "停用语音输入" : "Disabled" },
        { value: "passthrough", label: locale === "zh-CN" ? "实时语音直通（Live）" : "Live passthrough" },
        ...providerOpts,
      ];
    }
    if (role === "decide") {
      return [
        { value: "local", label: locale === "zh-CN" ? "本地规则判定（默认）" : "Local rules (default)" },
        ...providerOpts,
      ];
    }
    if (role === "motor") {
      return [
        { value: "direct", label: locale === "zh-CN" ? "直接映射坐标（默认）" : "Direct mapping (default)" },
        ...providerOpts,
      ];
    }
    return [
      { value: "os", label: locale === "zh-CN" ? "系统原生检查（默认）" : "OS check (default)" },
      ...providerOpts,
    ];
  };

  const knownRouteLabel = (role: RoleKey, route: RoleRoute | undefined) => {
    const { provider, model } = routeParts(route);
    const builtinMap: Record<string, string> =
      locale === "zh-CN"
        ? {
            disabled: "已停用",
            passthrough: "实时直通",
            local: "本地规则",
            direct: "直接映射",
            os: "系统检查",
          }
        : { disabled: "Disabled", passthrough: "Passthrough", local: "Local", direct: "Direct", os: "OS" };
    if (!provider) return locale === "zh-CN" ? "未配置" : "Unconfigured";
    const base = builtinMap[provider] ?? provider;
    return model ? `${base} · ${model}` : base;
  };

  const editingHasKey = originalName && providers[originalName] ? keyStatus(providers[originalName]).hasKey : false;
  const formKeyless = isKeylessKind(form.kind, form.endpoint);

  return (
    <div className="p-6">
      <PageHeader
        title={t("nav.models")}
        subtitle={
          locale === "zh-CN"
            ? "配置模型供应商、角色分工与 API 密钥。添加供应商时直接填入 API Key 即可独立保存。"
            : "Configure providers, five-role routing and per-provider API keys."
        }
        actions={
          <>
            <button className="btn-secondary" onClick={() => openAdd()}>
              <Layers size={15} />
              {locale === "zh-CN" ? "预设模板添加" : "Add from preset"}
            </button>
            <button className="btn-primary" onClick={() => openAdd()}>
              <Plus size={16} />
              {locale === "zh-CN" ? "添加供应商" : "Add provider"}
            </button>
          </>
        }
      />

      {cfg && !configBundle?.exists && (
        <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-l-4" style={{ borderLeftColor: "var(--accent)" }}>
          <div className="text-xs leading-relaxed">
            <div className="font-semibold text-[13px]">
              {locale === "zh-CN" ? "尚未生成配置文件（当前显示默认配置）" : "No configuration file yet"}
            </div>
            <div className="mt-0.5 muted mono">{configBundle?.path}</div>
            <div className="mt-1 muted">
              {locale === "zh-CN"
                ? "添加任意一个模型供应商或保存设置后，系统会自动创建包含简体中文配置的 deskdive.toml。"
                : "Saving any provider or setting will create deskdive.toml."}
            </div>
          </div>
        </div>
      )}

      {/* Inner tabs */}
      <div className="mb-5 flex items-center gap-1 rounded-xl bg-[var(--bg-card)] border p-1 w-fit" style={{ borderColor: "var(--border)" }}>
        <button
          className={`rounded-lg px-4 py-1.5 text-xs font-medium transition ${tab === "routing" ? "bg-brand-soft" : "muted hover:text-[var(--text)]"}`}
          onClick={() => setTab("routing")}
        >
          <Cpu size={13} className="mr-1.5 inline" />
          {locale === "zh-CN" ? "角色路由与供应商" : "Routing & Providers"}
        </button>
        <button
          className={`rounded-lg px-4 py-1.5 text-xs font-medium transition ${tab === "credentials" ? "bg-brand-soft" : "muted hover:text-[var(--text)]"}`}
          onClick={() => setTab("credentials")}
        >
          <KeyRound size={13} className="mr-1.5 inline" />
          {locale === "zh-CN" ? "API 密钥管理" : "API Keys"}
        </button>
        <button className="btn-ghost btn-sm ml-1" onClick={() => { refreshConfig(); loadCredentials(); }} title={t("common.refresh")}>
          <RefreshCw size={13} />
        </button>
      </div>

      {tab === "routing" ? (
        <>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">{locale === "zh-CN" ? "五角色推理路由" : "Five-Role Inference Routing"}</h2>
            <span className="text-[11px] subtle">
              {locale === "zh-CN" ? "仅 Brain 必填；修改绑定将在下次守护进程启动时生效" : "Only Brain is required"}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-5 mb-7">
            {ROLES.map((role) => {
              const Icon = ROLE_ICONS[role];
              const route = routing?.[role];
              const parts = routeParts(route);
              const opts = builtinOptions(role);
              const optsWithCurrent =
                parts.provider && !opts.some((o) => o.value === parts.provider)
                  ? [{ value: parts.provider, label: parts.provider }, ...opts]
                  : opts;
              return (
                <div key={role} className="card flex flex-col p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`rounded-lg p-2 ${role === "brain" ? "bg-brand-soft" : "bg-[var(--bg-elevated)]"}`}>
                        <Icon size={16} className={role === "brain" ? "text-brand-c" : "muted"} />
                      </div>
                      <div>
                        <div className="text-[13px] font-semibold">{t(`role.${role}`)}</div>
                        <div className="mono text-[10px] subtle">{t(`role.${role}.en`)}</div>
                      </div>
                    </div>
                    {role === "brain" && <ToneBadge tone="brand">{t("common.required")}</ToneBadge>}
                  </div>
                  <p className="mt-2.5 min-h-[32px] text-[11px] muted leading-relaxed">{t(`role.${role}.desc`)}</p>

                  <div className="mt-2 rounded-lg bg-[var(--bg-input)] px-2.5 py-2 text-[11.5px] font-medium border" style={{ borderColor: "var(--border)" }}>
                    <span className="truncate block" title={knownRouteLabel(role, route)}>
                      {knownRouteLabel(role, route)}
                    </span>
                  </div>

                  <div className="mt-3 space-y-2">
                    <Select
                      className="w-full"
                      value={parts.provider}
                      disabled={bindingRole === role}
                      onChange={(v) => {
                        setModelDrafts((d) => ({ ...d, [role]: "" }));
                        bindRoleNow(role, v, null);
                      }}
                      options={optsWithCurrent}
                    />
                    <div className="flex gap-1.5">
                      <input
                        className="input h-8 text-xs py-0"
                        placeholder={locale === "zh-CN" ? "模型 ID 覆盖（可选）" : "Model override (optional)"}
                        value={modelDrafts[role] ?? parts.model ?? ""}
                        onChange={(e) => setModelDrafts((d) => ({ ...d, [role]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            bindRoleNow(role, parts.provider, modelDrafts[role] ?? parts.model);
                          }
                        }}
                      />
                      <button
                        className="btn-secondary btn-sm h-8 shrink-0"
                        disabled={bindingRole === role}
                        onClick={() => bindRoleNow(role, parts.provider, modelDrafts[role] ?? parts.model)}
                      >
                        {bindingRole === role ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">
              {locale === "zh-CN" ? "已配置的模型供应商" : "Configured Providers"}
              <span className="ml-2 badge bg-[var(--bg-elevated)] muted">{Object.keys(providers).length}</span>
            </h2>
          </div>

          {Object.keys(providers).length === 0 ? (
            <div className="card flex flex-col items-center justify-center p-10 text-center">
              <Cpu size={34} className="text-brand-c opacity-70" />
              <h3 className="mt-3 text-[15px] font-semibold">
                {locale === "zh-CN" ? "还没有添加任何模型供应商" : "No providers yet"}
              </h3>
              <p className="mt-1.5 max-w-md text-xs muted leading-relaxed">
                {locale === "zh-CN"
                  ? "支持 DeepSeek、Gemini Live、通义千问、Kimi、智谱、Claude、本地 Ollama 以及任意 OpenAI 兼容接口。选预设模板后只需粘贴 API Key 即可。"
                  : "Add DeepSeek, Gemini, Qwen, OpenAI-compatible or local Ollama providers in seconds."}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                {PRESETS.slice(0, 5).map((p) => (
                  <button
                    key={p.id}
                    className="btn-secondary btn-sm"
                    onClick={() => openAdd(p)}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
                    {p.title}
                  </button>
                ))}
                <button className="btn-primary btn-sm" onClick={() => openAdd()}>
                  <Plus size={13} />
                  {locale === "zh-CN" ? "查看更多预设" : "More presets"}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Object.entries(providers).map(([name, p]) => {
                const ks = keyStatus(p);
                const pr = probes[name];
                return (
                  <div key={name} className="card flex flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[14.5px] font-semibold">{name}</span>
                          <span className="badge bg-[var(--bg-elevated)] muted mono text-[10px]">{p.kind}</span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <ToneBadge tone={ks.tone}>{ks.label}</ToneBadge>
                          {p.thinking && <ToneBadge tone="blue">思考模式</ToneBadge>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button className="btn-ghost btn-sm h-8 w-8 p-0" title={t("common.edit")} onClick={() => openEdit(name)}>
                          <Pencil size={14} />
                        </button>
                        <button className="btn-ghost btn-sm h-8 w-8 p-0 hover:text-red-c" title={t("common.delete")} onClick={() => setDeleteTarget(name)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs">
                      <div className="flex justify-between gap-3">
                        <span className="muted shrink-0">{locale === "zh-CN" ? "模型" : "Model"}</span>
                        <span className="mono truncate" title={p.model ?? undefined}>{p.model || "（按角色默认）"}</span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="muted shrink-0">{locale === "zh-CN" ? "接口" : "Endpoint"}</span>
                        <span className="mono truncate subtle" title={p.endpoint ?? undefined}>{p.endpoint || "默认端点"}</span>
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <span className="muted shrink-0">API 密钥</span>
                        <div className="flex items-center gap-1.5 min-w-0">
                          {ks.hasKey ? (
                            <span className="mono text-[11px] subtle tracking-widest">••••••••</span>
                          ) : (
                            <span className="text-[11px] subtle">{isKeylessKind(p.kind, p.endpoint) ? "无需密钥" : "未填写"}</span>
                          )}
                          {!isKeylessKind(p.kind, p.endpoint) || ks.hasKey ? (
                            <button
                              className="btn-ghost btn-sm h-6 px-1.5 text-[11px] text-brand-c"
                              onClick={() => openQuickKeyModal(name)}
                            >
                              {ks.hasKey ? "更换" : "填写"}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {pr?.loading && (
                      <div className="mt-3 flex items-center gap-2 rounded-xl bg-[var(--bg-input)] px-3 py-2 text-xs muted">
                        <Loader2 size={13} className="animate-spin text-brand-c" />
                        {locale === "zh-CN" ? "正在测试端点连通性…" : "Testing connectivity…"}
                      </div>
                    )}
                    {pr?.result && !pr.loading && (
                      <div
                        className={`mt-3 flex items-center justify-between rounded-xl px-3 py-2 text-xs ${
                          pr.result.status === "ok"
                            ? "bg-green-soft"
                            : pr.result.status === "auth_required"
                            ? "bg-amber-soft"
                            : "bg-red-soft"
                        }`}
                      >
                        <span>
                          {pr.result.status === "ok"
                            ? locale === "zh-CN" ? "端点可达" : "Reachable"
                            : pr.result.status === "auth_required"
                            ? locale === "zh-CN" ? "需要认证（密钥无效或未填）" : "Auth required"
                            : `${locale === "zh-CN" ? "连接失败" : "Failed"} (${stageZh(pr.result.stage, locale)})`}
                          {pr.result.http_status ? ` · HTTP ${pr.result.http_status}` : ""}
                        </span>
                        {pr.result.latency_ms != null && <span className="mono">{pr.result.latency_ms} ms</span>}
                      </div>
                    )}
                    {pr?.error && !pr.loading && (
                      <div className="mt-3 rounded-xl bg-red-soft px-3 py-2 text-xs">{pr.error}</div>
                    )}
                    <p className="mt-2 text-[10.5px] subtle leading-relaxed">
                      {locale === "zh-CN"
                        ? "注：「测试连接」只探测端点连通性、不发送密钥；401 表示端点在线但需鉴权。"
                        : "Note: probe checks reachability without sending secrets."}
                    </p>

                    <div className="mt-auto pt-3.5 flex items-center gap-2">
                      <button
                        className="btn-secondary btn-sm"
                        disabled={!!pr?.loading}
                        onClick={() => testProvider(name)}
                      >
                        <FlaskConical size={13} />
                        {locale === "zh-CN" ? "测试连接" : "Test"}
                      </button>
                      <div className="ml-auto">
                        <Select
                          className="w-[126px]"
                          value=""
                          onChange={(v) => {
                            if (v) bindRoleNow(v as RoleKey, name, p.model || null);
                          }}
                          options={[
                            { value: "", label: locale === "zh-CN" ? "绑定到角色…" : "Bind role…" },
                            ...ROLES.map((r) => ({ value: r, label: `${t(`role.${r}`)} (${r})` })),
                          ]}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="max-w-4xl space-y-4">
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="section-title">
                <Lock size={16} className="text-green-c" />
                {locale === "zh-CN" ? "按供应商独立管理 API 密钥" : "Per-provider API keys"}
              </div>
              <button className="btn-secondary btn-sm" onClick={() => { loadCredentials(); refreshConfig(); }}>
                <RefreshCw size={12} />
                {t("common.refresh")}
              </button>
            </div>
            <p className="text-xs muted leading-relaxed">
              {locale === "zh-CN"
                ? "每个供应商的 API 密钥单独保存在本机私有文件中（Windows 上仅你当前账户可读写），互不影响、互不覆盖。点击「设置密钥」直接粘贴密钥即可，无需填写任何环境变量名。"
                : "Each provider stores its own API key independently in the owner-only credential file."}
            </p>

            {Object.keys(providers).length === 0 ? (
              <div className="mt-5 rounded-xl bg-[var(--bg-input)] p-6 text-center text-xs muted border" style={{ borderColor: "var(--border)" }}>
                还没有配置模型供应商。请先到「角色路由与供应商」添加供应商，在添加时即可直接填入 API 密钥。
                <div className="mt-3">
                  <button className="btn-primary btn-sm" onClick={() => openAdd()}>
                    <Plus size={13} /> 添加供应商
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {Object.entries(providers).map(([name, p]) => {
                  const ks = keyStatus(p);
                  return (
                    <div
                      key={name}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
                      style={{ borderColor: "var(--border)", background: "var(--bg-input)" }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="rounded-lg p-2 bg-brand-soft">
                          <KeyRound size={15} className="text-brand-c" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-semibold">{name}</span>
                            <span className="badge bg-[var(--bg-elevated)] muted mono text-[10px]">{p.kind}</span>
                            <ToneBadge tone={ks.tone}>{ks.label}</ToneBadge>
                          </div>
                          <div className="mt-1 text-[11px] subtle">
                            模型：{p.model || "按默认"} · {ks.hasKey ? "密钥已保存在本机私有文件（••••••••）" : isKeylessKind(p.kind, p.endpoint) ? "本地模型通常无需密钥" : "尚未填入 API 密钥"}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button className="btn-primary btn-sm" onClick={() => openQuickKeyModal(name)}>
                          <KeyRound size={12} />
                          {ks.hasKey ? "更换密钥" : "设置密钥"}
                        </button>
                        {ks.hasKey && (
                          <button className="btn-ghost btn-sm hover:text-red-c" onClick={() => setClearKeyTarget(name)}>
                            清除
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Provider editor modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={originalName ? `${t("common.edit")}：${originalName}` : locale === "zh-CN" ? "添加模型供应商" : "Add Provider"}
        subtitle={locale === "zh-CN" ? "选择预设可自动填好接口地址和模型，再直接粘贴 API 密钥保存即可。" : "Pick a preset and paste your API key."}
        maxWidth="max-w-3xl"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setEditorOpen(false)}>
              {t("common.cancel")}
            </button>
            <button className="btn-primary" disabled={saving} onClick={saveProvider}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {t("common.save")}
            </button>
          </>
        }
      >
        {!originalName && (
          <div className="mb-5">
            <div className="mb-2 text-xs font-semibold muted">{locale === "zh-CN" ? "选择预设模板" : "Presets"}</div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              {PRESETS.map((p) => {
                const active = activePreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => choosePreset(p)}
                    title={p.desc}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      active ? "ring-2 ring-brand-500/40 border-brand-500/50" : "card-hover"
                    }`}
                    style={{
                      background: active ? "var(--accent-soft)" : "var(--bg-input)",
                      borderColor: active ? "var(--accent-border)" : "var(--border)",
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
                      <span className="text-[9.5px] subtle truncate ml-1">{p.badge}</span>
                    </div>
                    <div className="mt-1.5 text-xs font-semibold truncate">{p.title}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium">
              {locale === "zh-CN" ? "供应商名称（自定义标识）" : "Profile name"} <span className="text-brand-c">*</span>
            </label>
            <input
              className="input mono"
              value={form.name}
              disabled={!!originalName}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="deepseek"
            />
            <p className="mt-1 text-[10.5px] subtle">用于区分不同供应商，如 deepseek、kimi</p>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium">协议类型 (kind) <span className="text-brand-c">*</span></label>
            <Select
              className="w-full"
              value={form.kind}
              onChange={(v) => {
                const preset = PRESETS.find((p) => p.kind === v);
                setForm({
                  ...form,
                  kind: v,
                  liveVoice: v === "gemini-live" || v === "qwen-omni-realtime",
                  model: form.model || preset?.model || "",
                  endpoint: form.endpoint || preset?.endpoint || "",
                });
              }}
              options={[
                { value: "deepseek-chat", label: "deepseek-chat（DeepSeek）" },
                { value: "openai-compat", label: "openai-compat（OpenAI 兼容）" },
                { value: "gemini-live", label: "gemini-live（Gemini 实时语音）" },
                { value: "gemini-http", label: "gemini-http（Gemini HTTP）" },
                { value: "qwen-omni-realtime", label: "qwen-omni-realtime（通义千问实时）" },
                { value: "anthropic", label: "anthropic（Claude Messages）" },
                { value: "ollama", label: "ollama（本地 Ollama）" },
                { value: "openai-transcribe", label: "openai-transcribe（Whisper 语音转写）" },
                { value: "openai-grounding", label: "openai-grounding（本地视觉定位）" },
              ].some((o) => o.value === form.kind) ? [
                { value: "deepseek-chat", label: "deepseek-chat（DeepSeek）" },
                { value: "openai-compat", label: "openai-compat（OpenAI 兼容）" },
                { value: "gemini-live", label: "gemini-live（Gemini 实时语音）" },
                { value: "gemini-http", label: "gemini-http（Gemini HTTP）" },
                { value: "qwen-omni-realtime", label: "qwen-omni-realtime（通义千问实时）" },
                { value: "anthropic", label: "anthropic（Claude Messages）" },
                { value: "ollama", label: "ollama（本地 Ollama）" },
                { value: "openai-transcribe", label: "openai-transcribe（Whisper 语音转写）" },
                { value: "openai-grounding", label: "openai-grounding（本地视觉定位）" },
              ] : [{ value: form.kind, label: form.kind }, { value: "openai-compat", label: "openai-compat" }]}
            />
          </div>

          {/* Direct per-provider API key input */}
          <div className="sm:col-span-2 rounded-xl border p-3.5" style={{ borderColor: form.apiKey.trim() ? "var(--accent-border)" : "var(--border)", background: "var(--bg-input)" }}>
            <label className="mb-1.5 flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <KeyRound size={13} className="text-brand-c" />
                API 密钥 {formKeyless && <span className="font-normal subtle">（本地模型可留空）</span>}
              </span>
              {editingHasKey && !form.clearKey && <ToneBadge tone="green">已保存密钥</ToneBadge>}
              {form.clearKey && <ToneBadge tone="amber">保存后将清除密钥</ToneBadge>}
            </label>
            <div className="relative">
              <input
                className="input mono pr-10"
                type={showFormKey ? "text" : "password"}
                value={form.apiKey}
                disabled={form.clearKey}
                onChange={(e) => setForm({ ...form, apiKey: e.target.value, clearKey: false })}
                placeholder={
                  form.clearKey
                    ? "已标记清除密钥，保存后生效"
                    : editingHasKey
                    ? "已保存密钥（输入新密钥即覆盖，留空保持不变）"
                    : formKeyless
                    ? "本地模型无需填写，直接留空即可"
                    : "直接粘贴你的 API 密钥（例如 sk-...）"
                }
                autoComplete="off"
              />
              <button
                type="button"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 subtle hover:text-[var(--text)]"
                onClick={() => setShowFormKey((v) => !v)}
                title={showFormKey ? "隐藏密钥" : "显示密钥"}
              >
                {showFormKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] subtle">
              <span>
                {formKeyless
                  ? "本地服务默认免密钥；如你的本地网关要求鉴权，也可以填入密钥。"
                  : "密钥仅保存在本机私有文件中（仅你的账户可读），每个供应商独立保存互不覆盖。"}
              </span>
              {editingHasKey && (
                <button
                  type="button"
                  className={`text-[11px] font-medium ${form.clearKey ? "text-blue-c" : "text-red-c hover:underline"}`}
                  onClick={() => setForm({ ...form, clearKey: !form.clearKey, apiKey: "" })}
                >
                  {form.clearKey ? "取消清除" : "清除已保存密钥"}
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium">
              {locale === "zh-CN" ? "模型 ID" : "Model ID"}
              {["openai-compat", "anthropic", "gemini-http", "ollama", "deepseek-chat"].includes(form.kind) && (
                <span className="text-brand-c"> *</span>
              )}
            </label>
            <input
              className="input mono"
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
              placeholder={
                PRESETS.find((p) => p.id === activePreset)?.modelHint ??
                "deepseek-chat / kimi-latest / qwen2.5vl:7b"
              }
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium">{locale === "zh-CN" ? "接口地址" : "Endpoint URL"}</label>
            <input
              className="input mono"
              value={form.endpoint}
              onChange={(e) => setForm({ ...form, endpoint: e.target.value })}
              placeholder="https://api.example.com/v1（留空使用默认）"
            />
          </div>

          {form.kind === "qwen-omni-realtime" && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium">{locale === "zh-CN" ? "百炼地域" : "DashScope Region"}</label>
                <Select
                  className="w-full"
                  value={form.region}
                  onChange={(v) => setForm({ ...form, region: v as "beijing" | "singapore" })}
                  options={[
                    { value: "beijing", label: "华北2（北京）" },
                    { value: "singapore", label: "新加坡" },
                  ]}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium">{locale === "zh-CN" ? "工作空间 ID（可选）" : "Workspace ID"}</label>
                <input
                  className="input mono"
                  value={form.workspaceId}
                  onChange={(e) => setForm({ ...form, workspaceId: e.target.value })}
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium">{locale === "zh-CN" ? "深度思考 (thinking)" : "Thinking mode"}</label>
            <Select
              className="w-full"
              value={form.thinking}
              onChange={(v) => setForm({ ...form, thinking: v })}
              options={[
                { value: "default", label: locale === "zh-CN" ? "默认（由模型决定）" : "Default" },
                { value: "true", label: locale === "zh-CN" ? "开启思考" : "Enabled" },
                { value: "false", label: locale === "zh-CN" ? "关闭思考（降低延迟）" : "Disabled (faster)" },
              ]}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium">{locale === "zh-CN" ? "请求超时（秒，可选）" : "Timeout seconds"}</label>
            <input
              className="input mono"
              value={form.timeoutSecs}
              onChange={(e) => setForm({ ...form, timeoutSecs: e.target.value })}
              placeholder="60"
            />
          </div>
        </div>

        {(form.kind === "gemini-live" || form.kind === "qwen-omni-realtime") && (
          <div className="mt-4 rounded-xl border p-3" style={{ borderColor: "var(--border)", background: "var(--bg-input)" }}>
            <Toggle
              label={locale === "zh-CN" ? "启用实时语音直通（Speech = passthrough）" : "Live voice passthrough"}
              desc={locale === "zh-CN" ? "开启后语音将直接流式送入该实时模型，跳过独立语音识别步骤。" : "Stream microphone audio directly into the realtime model."}
              checked={form.liveVoice}
              onChange={(v) => setForm({ ...form, liveVoice: v })}
            />
          </div>
        )}

        <div className="mt-4 rounded-xl border p-3" style={{ borderColor: "var(--border)", background: "var(--bg-input)" }}>
          <Toggle
            label={locale === "zh-CN" ? "同时设为 Brain 主模型" : "Bind as Brain model"}
            desc={locale === "zh-CN" ? "保存后立即更新路由绑定（守护进程重启后加载新模型与密钥）。" : "Also bind this provider to the Brain role."}
            checked={bindAsBrain}
            onChange={setBindAsBrain}
          />
        </div>

        <div className="mt-3 text-[11px] muted flex items-center gap-1.5">
          <Link2 size={12} />
          <span>
            {locale === "zh-CN"
              ? "提示：保存后若守护进程已在运行，点右上角循环箭头「重启守护进程」即可让新模型和密钥生效。"
              : "Restart the daemon to apply new model and key settings."}
          </span>
        </div>
      </Modal>

      {/* Quick per-provider API key modal */}
      <Modal
        open={quickKeyName !== null}
        onClose={() => setQuickKeyName(null)}
        title={quickKeyName ? `设置 API 密钥 — ${quickKeyName}` : ""}
        subtitle="密钥将独立保存到本机私有文件，仅你的 Windows 账户可读取，不影响其他供应商。"
        maxWidth="max-w-md"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setQuickKeyName(null)} disabled={quickKeyBusy}>
              {t("common.cancel")}
            </button>
            <button className="btn-primary" disabled={quickKeyBusy || !quickKeyValue.trim()} onClick={saveQuickKey}>
              {quickKeyBusy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {t("common.save")}
            </button>
          </>
        }
      >
        <label className="mb-1.5 block text-xs font-medium">API 密钥</label>
        <div className="relative">
          <input
            className="input mono pr-10"
            type={quickKeyShow ? "text" : "password"}
            value={quickKeyValue}
            onChange={(e) => setQuickKeyValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) saveQuickKey();
            }}
            placeholder="直接粘贴你的 API 密钥（sk-...）"
            autoComplete="off"
            autoFocus
          />
          <button
            className="absolute right-2.5 top-1/2 -translate-y-1/2 subtle"
            onClick={() => setQuickKeyShow((v) => !v)}
            title={quickKeyShow ? "隐藏" : "显示"}
          >
            {quickKeyShow ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
        <p className="mt-2.5 text-[11px] subtle leading-relaxed">
          如果守护进程当前正在运行，保存后请点击右上角「重启守护进程」让新密钥被模型加载。
        </p>
      </Modal>

      <ConfirmDialog
        open={clearKeyTarget !== null}
        title={locale === "zh-CN" ? "清除 API 密钥" : "Clear API key"}
        description={clearKeyTarget ? `确定清除「${clearKeyTarget}」已保存的 API 密钥吗？清除后该模型需要重新填入密钥才能调用。` : ""}
        danger
        loading={clearKeyBusy}
        onClose={() => setClearKeyTarget(null)}
        onConfirm={clearProviderKey}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={locale === "zh-CN" ? "删除模型供应商" : "Remove provider"}
        description={
          deleteTarget
            ? locale === "zh-CN"
              ? `确定删除供应商「${deleteTarget}」吗？引用它的角色会自动回退为默认本地配置。此操作不会删除已保存的 API 密钥。`
              : `Remove provider "${deleteTarget}"?`
            : ""
        }
        danger
        loading={deleteBusy}
        onClose={() => setDeleteTarget(null)}
        onConfirm={removeProviderNow}
      />
    </div>
  );
}

function stageZh(stage: string, locale: string): string {
  if (locale !== "zh-CN") return stage;
  const map: Record<string, string> = {
    endpoint: "端点",
    dns: "DNS 解析",
    tcp: "TCP 连接",
    tls: "TLS 握手",
    http: "HTTP 请求",
    websocket: "WebSocket 握手",
    timeout: "超时",
  };
  return map[stage] ?? stage;
}
