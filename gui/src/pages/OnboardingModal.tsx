import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api } from "../api";
import { friendlyError, modeDesc, modeLabel, useI18n } from "../i18n";
import { useApp } from "../context/AppContext";
import { LogoMark, Modal, useToast } from "../components/Primitives";
import type { ExecutionModeTag, ProviderConfig } from "../types";

interface WizardPreset {
  id: string;
  title: string;
  name: string;
  kind: string;
  model: string;
  endpoint: string;
  apiKeyEnv: string;
  liveVoice?: boolean;
  keyless?: boolean;
}

const WIZARD_PRESETS: WizardPreset[] = [
  {
    id: "deepseek",
    title: "DeepSeek",
    name: "deepseek",
    kind: "deepseek-chat",
    model: "deepseek-chat",
    endpoint: "https://api.deepseek.com",
    apiKeyEnv: "DEEPSEEK_API_KEY",
  },
  {
    id: "gemini-live",
    title: "Gemini Live（语音）",
    name: "live",
    kind: "gemini-live",
    model: "gemini-4-live",
    endpoint: "",
    apiKeyEnv: "GEMINI_API_KEY",
    liveVoice: true,
  },
  {
    id: "qwen",
    title: "通义千问 Omni",
    name: "qwen",
    kind: "qwen-omni-realtime",
    model: "qwen3.8-omni-flash-realtime",
    endpoint: "",
    apiKeyEnv: "DASHSCOPE_API_KEY",
    liveVoice: true,
  },
  {
    id: "kimi",
    title: "Kimi 月之暗面",
    name: "kimi",
    kind: "openai-compat",
    model: "kimi-latest",
    endpoint: "https://api.moonshot.cn/v1",
    apiKeyEnv: "MOONSHOT_API_KEY",
  },
  {
    id: "zhipu",
    title: "智谱 GLM-4V",
    name: "zhipu",
    kind: "openai-compat",
    model: "glm-4v-flash",
    endpoint: "https://open.bigmodel.cn/api/paas/v4",
    apiKeyEnv: "ZHIPU_API_KEY",
  },
  {
    id: "ollama",
    title: "本地 Ollama（免费）",
    name: "ollama",
    kind: "ollama",
    model: "qwen2.5vl:7b",
    endpoint: "http://127.0.0.1:11434",
    apiKeyEnv: "",
    keyless: true,
  },
];

export default function OnboardingModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { configBundle, refreshConfig, startDaemon, connected } = useApp();
  const { t, locale } = useI18n();
  const toast = useToast();

  const [step, setStep] = useState(1);
  const [mode, setMode] = useState<ExecutionModeTag>("step_confirm");
  const [presetId, setPresetId] = useState("deepseek");
  const [model, setModel] = useState("deepseek-chat");
  const [endpoint, setEndpoint] = useState("https://api.deepseek.com");
  const [apiKeyEnv, setApiKeyEnv] = useState("DEEPSEEK_API_KEY");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [autoStart, setAutoStart] = useState(true);
  const [finishing, setFinishing] = useState(false);

  const preset = WIZARD_PRESETS.find((p) => p.id === presetId) ?? WIZARD_PRESETS[0];

  const selectPreset = (p: WizardPreset) => {
    setPresetId(p.id);
    setModel(p.model);
    setEndpoint(p.endpoint);
    setApiKeyEnv(p.apiKeyEnv);
    setApiKey("");
  };

  const finish = async () => {
    const cfg: ProviderConfig = {
      kind: preset.kind,
      model: model.trim() || null,
      endpoint: endpoint.trim() || null,
      api_key_env: apiKeyEnv.trim() || null,
      thinking: preset.kind === "deepseek-chat" ? false : null,
    };
    if (preset.kind === "qwen-omni-realtime") {
      cfg.region = "beijing";
    }
    setFinishing(true);
    try {
      await api.saveProvider(preset.name, cfg, null);
      await api.bindRole("brain", preset.name, model.trim() || null);
      if (preset.liveVoice) {
        await api.bindRole("speech", "passthrough");
      } else {
        await api.bindRole("speech", "disabled");
      }
      if (apiKey.trim() && apiKeyEnv.trim()) {
        await api.setCredential(apiKeyEnv.trim(), apiKey.trim());
      }
      await api.updateConfigValues({
        "ui.locale": "zh-CN",
        "control.execution_mode": mode,
        "ui.onboarding_completed": true,
      });
      await refreshConfig();

      if (autoStart && !connected) {
        try {
          await startDaemon();
        } catch {
          // Daemon start error already toasted; user can start manually from console.
        }
      }
      toast.success(
        locale === "zh-CN"
          ? "初始配置已完成，欢迎使用全中文 DeskDive！"
          : "Setup complete!"
      );
      setStep(1);
      onClose();
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setFinishing(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={step === 1 ? "欢迎使用 DeskDive 桌面智能体" : step === 2 ? "选择你的 AI 大脑" : "确认并完成设置"}
      subtitle={
        step === 1
          ? "三步完成初始配置，全部界面与提示已适配简体中文"
          : step === 2
          ? "选一个常用的模型供应商，填入 API Key 即可开始（也可以稍后再填）"
          : "检查你的初始配置摘要"
      }
      maxWidth="max-w-2xl"
      footer={
        <>
          <button className="btn-ghost mr-auto" onClick={() => { sessionStorage.setItem("deskdive.gui.onboarding_dismissed", "1"); onClose(); }} disabled={finishing}>
            稍后再配置
          </button>
          {step > 1 && (
            <button className="btn-secondary" onClick={() => setStep(step - 1)} disabled={finishing}>
              <ArrowLeft size={14} />
              上一步
            </button>
          )}
          {step < 3 ? (
            <button className="btn-primary" onClick={() => setStep(step + 1)}>
              下一步
              <ArrowRight size={14} />
            </button>
          ) : (
            <button className="btn-primary" onClick={finish} disabled={finishing}>
              {finishing ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              完成{autoStart ? "并启动" : "配置"}
            </button>
          )}
        </>
      }
    >
      {/* Step indicator */}
      <div className="mb-5 flex items-center gap-2">
        {[1, 2, 3].map((n) => (
          <React.Fragment key={n}>
            <div
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold transition ${
                step >= n ? "bg-brand-500 text-white" : "bg-[var(--bg-elevated)] muted"
              }`}
            >
              {step > n ? <Check size={12} /> : n}
            </div>
            {n < 3 && (
              <div className={`h-0.5 flex-1 rounded ${step > n ? "bg-brand-500" : "bg-[var(--bg-elevated)]"}`} />
            )}
          </React.Fragment>
        ))}
      </div>

      {step === 1 && (
        <div>
          <div className="flex items-center gap-3.5 rounded-2xl border p-4 mb-4" style={{ borderColor: "var(--border)", background: "var(--bg-input)" }}>
            <LogoMark size={42} glow />
            <div className="text-xs muted leading-relaxed">
              <div className="text-[13px] font-semibold text-[var(--text)]">纯 Rust 轻量内核 · 现代化中文工作台</div>
              支持屏幕观察、键鼠控制、悬浮标注、本地安全确认，兼容任意大模型与 MCP 编程助手。
            </div>
          </div>

          <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold">
            <ShieldCheck size={14} className="text-green-c" />
            选择默认安全执行模式
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {(["step_confirm", "standard", "dry_run", "guide"] as ExecutionModeTag[]).map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`rounded-xl border p-3 text-left transition ${active ? "border-brand-500/50 bg-brand-soft" : "card-hover"}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">{modeLabel(m, "zh-CN")}</span>
                    {m === "step_confirm" ? (
                      <span className="badge bg-brand-soft text-[10px]">新手推荐</span>
                    ) : active ? (
                      <CheckCircle2 size={14} className="text-brand-c" />
                    ) : null}
                  </div>
                  <p className="mt-1 text-[11px] muted leading-relaxed">{modeDesc(m, "zh-CN")}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 mb-4">
            {WIZARD_PRESETS.map((p) => {
              const active = presetId === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => selectPreset(p)}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold text-left transition ${active ? "border-brand-500/50 bg-brand-soft" : "card-hover"}`}
                >
                  {p.title}
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">模型 ID</label>
                <input className="input mono text-xs" value={model} onChange={(e) => setModel(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">密钥变量名</label>
                <input
                  className="input mono text-xs"
                  value={apiKeyEnv}
                  disabled={preset.keyless}
                  onChange={(e) => setApiKeyEnv(e.target.value)}
                  placeholder={preset.keyless ? "本地模型免密钥" : "DEEPSEEK_API_KEY"}
                />
              </div>
            </div>
            {preset.kind === "openai-compat" || preset.kind === "deepseek-chat" || preset.kind === "ollama" ? (
              <div>
                <label className="mb-1 block text-xs font-medium">接口地址</label>
                <input className="input mono text-xs" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} />
              </div>
            ) : null}

            {!preset.keyless && (
              <div>
                <label className="mb-1 block text-xs font-medium">
                  粘贴你的 API Key <span className="font-normal subtle">（加密权限保护地存入本机私有文件，可稍后填写）</span>
                </label>
                <div className="relative">
                  <input
                    className="input mono pr-10 text-xs"
                    type={showKey ? "text" : "password"}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="sk-..."
                    autoComplete="off"
                  />
                  <button
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 subtle"
                    onClick={() => setShowKey((v) => !v)}
                  >
                    {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
            )}
            {preset.keyless && (
              <p className="text-xs muted leading-relaxed rounded-xl bg-blue-soft p-3">
                本地 Ollama 无需 API Key，请确认已在本机运行 <span className="mono">ollama serve</span> 并拉取对应模型（如 <span className="mono">ollama pull {model}</span>）。
              </p>
            )}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="rounded-2xl border p-4 space-y-2.5 text-xs" style={{ borderColor: "var(--border)", background: "var(--bg-input)" }}>
            <SummaryRow label="配置文件" value={configBundle?.path ?? "~/.config/deskdive/deskdive.toml"} mono />
            <SummaryRow label="界面与悬浮窗语言" value="简体中文（zh-CN）" />
            <SummaryRow label="安全执行模式" value={modeLabel(mode, "zh-CN")} />
            <SummaryRow label="主模型 (Brain)" value={`${preset.name} / ${model || "未指定"}`} mono />
            <SummaryRow
              label="API 密钥"
              value={
                preset.keyless
                  ? "本地模型免密钥"
                  : apiKey.trim()
                  ? `已填入（将写入私有文件 ${apiKeyEnv}）`
                  : `稍后填入（变量名 ${apiKeyEnv}）`
              }
            />
          </div>

          {!preset.keyless && !apiKey.trim() && (
            <p className="rounded-xl bg-amber-soft p-3 text-xs leading-relaxed">
              提示：你还没有填入 API Key。完成后可前往「模型与路由 → API 密钥管理」随时添加密钥，添加后重启守护进程即可生效。
            </p>
          )}

          <label className="flex items-center gap-2.5 cursor-pointer text-xs font-medium">
            <input
              type="checkbox"
              checked={autoStart}
              onChange={(e) => setAutoStart(e.target.checked)}
              className="accent-[#EE5A36] h-4 w-4"
            />
            <Play size={13} className="text-brand-c" />
            完成后立即启动 DeskDive 守护进程
          </label>
        </div>
      )}
    </Modal>
  );
}

function SummaryRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="muted shrink-0">{label}</span>
      <span className={`text-right break-all ${mono ? "mono" : "font-medium"}`}>{value}</span>
    </div>
  );
}
