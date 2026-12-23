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
  X,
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
  apiKeyEnv: string;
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
    apiKeyEnv: "DEEPSEEK_API_KEY",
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
    apiKeyEnv: "GEMINI_API_KEY",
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
    apiKeyEnv: "DASHSCOPE_API_KEY",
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
    apiKeyEnv: "GEMINI_API_KEY",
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
    apiKeyEnv: "MOONSHOT_API_KEY",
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
    apiKeyEnv: "ZHIPU_API_KEY",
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
    apiKeyEnv: "OPENAI_API_KEY",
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
    apiKeyEnv: "ANTHROPIC_API_KEY",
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
    apiKeyEnv: "",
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
    apiKeyEnv: "OPENAI_API_KEY",
    color: "#EE5A36",
  },
];

interface ProviderForm {
  name: string;
  kind: string;
  model: string;
  endpoint: string;
  apiKeyEnv: string;
  credentialName: string;
  thinking: string; // "default" | "true" | "false"
  protocol: string;
  region: "beijing" | "singapore";
  workspaceId: string;
  reasoningEffort: string;
  visionMaxEdge: string;
  timeoutSecs: string;
  liveVoice: boolean;
}

function formFromProvider(name: string, p?: ProviderConfig, preset?: Preset): ProviderForm {
  return {
    name,
    kind: p?.kind ?? preset?.kind ?? "openai-compat",
    model: p?.model ?? preset?.model ?? "",
    endpoint: p?.endpoint ?? preset?.endpoint ?? "",
    apiKeyEnv: p?.api_key_env ?? preset?.apiKeyEnv ?? "",
    credentialName: p?.credential_name ?? "",
    thinking:
      p?.thinking === true ? "true" : p?.thinking === false ? "false" : "default",
    protocol: p?.protocol ?? "",
    region: p?.region ?? preset?.region ?? "beijing",
    workspaceId: p?.workspace_id ?? "",
    reasoningEffort: p?.reasoning_effort ?? "",
    visionMaxEdge: p?.vision_max_edge ? String(p.vision_max_edge) : "",
    timeoutSecs: p?.timeout_secs ? String(p.timeout_secs) : "",
    liveVoice: preset?.liveVoice ?? (p?.kind === "gemini-live" || p?.kind === "qwen-omni-realtime"),
  };
}

function tomlProvider(f: ProviderForm): ProviderConfig {
  const s = (v: string) => (v.trim() ? v.trim() : null);
  const n = (v: string) => (v.trim() && !Number.isNaN(Number(v)) ? Number(v) : null);
  const cfg: ProviderConfig = {
    kind: f.kind.trim(),
    endpoint: s(f.endpoint),
    model: s(f.model),
    api_key_env: s(f.apiKeyEnv),
    credential_name: s(f.credentialName),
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
  const { configBundle, refreshConfig, connected, setNeedsRestartHint } = useApp();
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

  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Credentials form
  const [credName, setCredName] = useState("");
  const [credValue, setCredValue] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [credSaving, setCredSaving] = useState(false);
  const [credDelete, setCredDelete] = useState<string | null>(null);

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
      // Ignore on first run if directory does not exist yet.
    }
  }, []);

  useEffect(() => {
    loadCredentials();
  }, [loadCredentials, configBundle?.exists]);

  const keyStatus = (name: string, p: ProviderConfig): { label: string; tone: string } => {
    const keyName = p.credential_name || p.api_key_env;
    const noKeyKind = p.kind === "ollama" || p.kind === "openai-grounding" || p.kind === "vla-msgpack" || p.kind === "systemone" || p.kind === "os_then_vlx";
    if (!keyName && noKeyKind) return { label: locale === "zh-CN" ? "免密钥（本地）" : "Keyless (local)", tone: "blue" };
    if (!keyName) return { label: locale === "zh-CN" ? "默认密钥名" : "Default env", tone: "muted" };
    if (credentials.includes(keyName)) return { label: locale === "zh-CN" ? "已配置密钥" : "Key stored", tone: "green" };
    return { label: locale === "zh-CN" ? "待填密钥" : "Key missing", tone: "amber" };
  };

  const openAdd = () => {
    setOriginalName(null);
    setActivePreset("deepseek");
    setForm(formFromProvider(PRESETS[0].name, undefined, PRESETS[0]));
    setBindAsBrain(true);
    setEditorOpen(true);
  };

  const openEdit = (name: string) => {
    const p = providers[name];
    if (!p) return;
    setOriginalName(name);
    setActivePreset("");
    setForm(formFromProvider(name, p));
    setBindAsBrain(false);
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
    setForm(formFromProvider(nextName, undefined, p));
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
    setSaving(true);
    try {
      await api.saveProvider(name, tomlProvider(form), originalName);
      if (!originalName && name !== form.name.trim()) {
        // Should not happen, names match.
      }
      if (bindAsBrain || originalName) {
        if (bindAsBrain) {
          await api.bindRole("brain", name, form.model.trim() || null);
          if (form.liveVoice) {
            await api.bindRole("speech", "passthrough");
          }
        }
      }
      await refreshConfig();
      setNeedsRestartHint(true);
      toast.success(
        locale === "zh-CN"
          ? `供应商「${name}」已保存${bindAsBrain ? "并设为 Brain 主模型" : ""}。重启守护进程后生效。`
          : "Provider saved."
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
      // Rebind roles referencing this provider back to safe defaults first.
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

  const saveCred = async () => {
    if (!credName.trim() || !credValue.trim()) {
      toast.warning(locale === "zh-CN" ? "请填写密钥名称和密钥值。" : "Enter key name and value.");
      return;
    }
    setCredSaving(true);
    try {
      await api.setCredential(credName.trim(), credValue);
      setCredValue("");
      await loadCredentials();
      toast.success(locale === "zh-CN" ? "密钥已安全保存到本机私有文件（仅当前用户可读）。" : "Credential saved securely.");
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setCredSaving(false);
    }
  };

  const removeCred = async () => {
    if (!credDelete) return;
    try {
      await api.removeCredential(credDelete);
      await loadCredentials();
      toast.success(locale === "zh-CN" ? "密钥已删除" : "Credential removed");
      setCredDelete(null);
    } catch (e) {
      toast.error(friendlyError(e, locale));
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

  return (
    <div className="p-6">
      <PageHeader
        title={t("nav.models")}
        subtitle={
          locale === "zh-CN"
            ? "配置模型供应商、角色分工与 API 密钥。修改模型路由后重启守护进程即可生效。"
            : "Configure providers, five-role routing and API credentials."
        }
        actions={
          <>
            <button className="btn-secondary" onClick={openAdd} title={locale === "zh-CN" ? "从内置预设快速创建" : "Add from preset"}>
              <Layers size={15} />
              {locale === "zh-CN" ? "预设模板添加" : "Add from preset"}
            </button>
            <button className="btn-primary" onClick={openAdd}>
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

      {cfg?.version && cfg.version !== 1 ? (
        <div className="card mb-4 p-4 text-amber-c text-xs">检测到旧版配置，请先在「偏好设置」中查看或迁移。</div>
      ) : null}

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
          API {locale === "zh-CN" ? "密钥管理" : "Keys"}
          {credentials.length > 0 && (
            <span className="ml-1.5 badge bg-[var(--bg-elevated)] muted">{credentials.length}</span>
          )}
        </button>
        <button className="btn-ghost btn-sm ml-1" onClick={() => refreshConfig()} title={t("common.refresh")}>
          <RefreshCw size={13} />
        </button>
      </div>

      {tab === "routing" ? (
        <>
          {/* Five-role routing */}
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

          {/* Provider list */}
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
                  ? "DeskDive 支持 DeepSeek、Gemini Live、通义千问、Kimi、智谱、Claude、本地 Ollama 以及任意 OpenAI 兼容接口。从预设模板添加只需填入 API Key。"
                  : "Add DeepSeek, Gemini, Qwen, OpenAI-compatible or local Ollama providers in seconds."}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                {PRESETS.slice(0, 5).map((p) => (
                  <button
                    key={p.id}
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      openAdd();
                      choosePreset(p);
                    }}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
                    {p.title}
                  </button>
                ))}
                <button className="btn-primary btn-sm" onClick={openAdd}>
                  <Plus size={13} />
                  {locale === "zh-CN" ? "查看更多预设" : "More presets"}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Object.entries(providers).map(([name, p]) => {
                const ks = keyStatus(name, p);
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
                        <span className="muted shrink-0">{locale === "zh-CN" ? "端点" : "Endpoint"}</span>
                        <span className="mono truncate subtle" title={p.endpoint ?? undefined}>{p.endpoint || "默认端点"}</span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="muted shrink-0">{locale === "zh-CN" ? "密钥变量" : "Key var"}</span>
                        <span className="mono truncate subtle">{p.credential_name || p.api_key_env || "—"}</span>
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
                        ? "注：无密钥连通性测试不发送你的密钥（401 表示端点在线但需认证，属正常现象）。"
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
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <div className="space-y-4 lg:col-span-3">
            <div className="card p-5">
              <div className="section-title mb-3">
                <Lock size={16} className="text-green-c" />
                {locale === "zh-CN" ? "私有密钥文件（推荐）" : "Private credential store"}
              </div>
              <p className="text-xs muted leading-relaxed">
                {locale === "zh-CN"
                  ? "密钥保存在 ~/.config/deskdive/env 文件中。Windows 上会自动设置 ACL，仅当前 Windows 用户 SID 可读写。写入过程通过标准输入传递，不会出现在命令行参数或配置文件里。"
                  : "Credentials are stored in ~/.config/deskdive/env with owner-only permissions."}
              </p>

              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    {locale === "zh-CN" ? "密钥名称（即环境变量名）" : "Credential name (env var)"}
                  </label>
                  <input
                    className="input mono"
                    value={credName}
                    onChange={(e) => setCredName(e.target.value)}
                    placeholder="DEEPSEEK_API_KEY"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {Array.from(
                      new Set(
                        [
                          "DEEPSEEK_API_KEY",
                          "GEMINI_API_KEY",
                          "OPENAI_API_KEY",
                          "ANTHROPIC_API_KEY",
                          "DASHSCOPE_API_KEY",
                          "MOONSHOT_API_KEY",
                          "ZHIPU_API_KEY",
                          ...Object.values(providers)
                            .map((p) => p.credential_name || p.api_key_env)
                            .filter(Boolean),
                        ]
                      )
                    ).slice(0, 10)
                      .map((k) => (
                        <button
                          key={k}
                          className="badge bg-[var(--bg-input)] muted hover:text-brand-c cursor-pointer mono border"
                          style={{ borderColor: "var(--border)" }}
                          onClick={() => setCredName(String(k))}
                        >
                          {k}
                        </button>
                      ))}
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium">{locale === "zh-CN" ? "密钥值" : "Secret value"}</label>
                  <div className="relative">
                    <input
                      className="input mono pr-10"
                      type={showSecret ? "text" : "password"}
                      value={credValue}
                      onChange={(e) => setCredValue(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && saveCred()}
                      placeholder="sk-..."
                      autoComplete="off"
                    />
                    <button
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 subtle hover:text-[var(--text)]"
                      onClick={() => setShowSecret((v) => !v)}
                    >
                      {showSecret ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <button className="btn-primary" disabled={credSaving} onClick={saveCred}>
                  {credSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  {locale === "zh-CN" ? "保存密钥" : "Save credential"}
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2">
            <div className="card p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="section-title">
                  <KeyRound size={15} className="text-brand-c" />
                  {locale === "zh-CN" ? "已保存的密钥条目" : "Stored entries"}
                </div>
                <button className="btn-ghost btn-sm h-7 px-2" onClick={loadCredentials}>
                  <RefreshCw size={12} />
                </button>
              </div>
              {credentials.length === 0 ? (
                <p className="py-6 text-center text-xs subtle">
                  {locale === "zh-CN" ? "尚未在私有文件中保存密钥。" : "No credentials stored yet."}
                </p>
              ) : (
                <div className="space-y-2">
                  {credentials.map((k) => (
                    <div
                      key={k}
                      className="flex items-center justify-between rounded-xl border px-3 py-2.5"
                      style={{ borderColor: "var(--border)", background: "var(--bg-input)" }}
                    >
                      <div className="min-w-0">
                        <div className="mono text-xs font-medium truncate">{k}</div>
                        <div className="mono text-[11px] subtle tracking-widest">••••••••••••</div>
                      </div>
                      <button className="btn-ghost btn-sm h-7 w-7 p-0 hover:text-red-c" onClick={() => setCredDelete(k)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-4 text-[11px] muted leading-relaxed">
                {locale === "zh-CN"
                  ? "提示：如果你已经通过 Windows 系统环境变量设置了同名 API Key，DeskDive 会优先读取系统环境变量。"
                  : "System environment variables take precedence over stored entries."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Provider editor modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={originalName ? `${t("common.edit")}：${originalName}` : locale === "zh-CN" ? "添加模型供应商" : "Add Provider"}
        subtitle={locale === "zh-CN" ? "选择预设模板可自动填充接口地址与密钥变量名，你只需填入模型与 API Key。" : "Pick a preset and fill in model and API key."}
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
              {locale === "zh-CN" ? "配置名称（英文标识）" : "Profile name"} <span className="text-brand-c">*</span>
            </label>
            <input
              className="input mono"
              value={form.name}
              disabled={!!originalName}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="deepseek"
            />
            <p className="mt-1 text-[10.5px] subtle">用于路由引用，如 deepseek / live / custom</p>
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
                  apiKeyEnv: form.apiKeyEnv || preset?.apiKeyEnv || "",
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
            <label className="mb-1.5 block text-xs font-medium">{locale === "zh-CN" ? "接口地址 (endpoint)" : "Endpoint URL"}</label>
            <input
              className="input mono"
              value={form.endpoint}
              onChange={(e) => setForm({ ...form, endpoint: e.target.value })}
              placeholder="https://api.example.com/v1（留空使用默认）"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium">{locale === "zh-CN" ? "API 密钥环境变量名" : "API key env name"}</label>
            <input
              className="input mono"
              value={form.apiKeyEnv}
              onChange={(e) => setForm({ ...form, apiKeyEnv: e.target.value })}
              placeholder="DEEPSEEK_API_KEY"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium">{locale === "zh-CN" ? "命名密钥槽位（可选）" : "Credential slot (optional)"}</label>
            <input
              className="input mono"
              value={form.credentialName}
              onChange={(e) => setForm({ ...form, credentialName: e.target.value })}
              placeholder={locale === "zh-CN" ? "多账号时使用，留空则用上方变量名" : "Optional"}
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
            desc={locale === "zh-CN" ? "保存后立即更新路由绑定（守护进程重启后加载新模型）。" : "Also bind this provider to the Brain role."}
            checked={bindAsBrain}
            onChange={setBindAsBrain}
          />
        </div>

        <div className="mt-3 text-[11px] muted flex items-center gap-1.5">
          <Link2 size={12} />
          <span>
            {locale === "zh-CN"
              ? "保存后请到上方「API 密钥管理」填入对应的 API Key（也可提前保存）。"
              : "Remember to store the matching API key afterwards."}
          </span>
        </div>
      </Modal>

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

      <ConfirmDialog
        open={credDelete !== null}
        title={locale === "zh-CN" ? "删除密钥条目" : "Delete credential"}
        description={
          credDelete
            ? locale === "zh-CN"
              ? `确定从私有密钥文件中删除「${credDelete}」吗？删除后使用它的模型将无法通过文件读取密钥。`
              : `Delete credential "${credDelete}"?`
            : ""
        }
        danger
        onClose={() => setCredDelete(null)}
        onConfirm={removeCred}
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
