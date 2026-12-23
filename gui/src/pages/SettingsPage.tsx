import React, { useEffect, useState } from "react";
import {
  Check,
  Code2,
  Compass,
  FileCode2,
  FolderOpen,
  Languages,
  Monitor,
  Moon,
  Palette,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  Sparkles,
  Sun,
  Video,
} from "lucide-react";
import { api } from "../api";
import { friendlyError, modeDesc, modeLabel, useI18n } from "../i18n";
import { useApp } from "../context/AppContext";
import {
  PageHeader,
  Select,
  Toggle,
  ToneBadge,
  useToast,
} from "../components/Primitives";
import type { ExecutionModeTag, HudAnchorTag, HudStyleTag } from "../types";

const MODE_ORDER: ExecutionModeTag[] = ["standard", "step_confirm", "dry_run", "guide"];

const ANCHOR_POS: Record<HudAnchorTag, string> = {
  "top-left": "top-2.5 left-2.5",
  "top-right": "top-2.5 right-2.5",
  "middle-left": "top-1/2 -translate-y-1/2 left-2.5",
  "middle-right": "top-1/2 -translate-y-1/2 right-2.5",
  "bottom-left": "bottom-2.5 left-2.5",
  "bottom-right": "bottom-2.5 right-2.5",
};

const ANCHOR_LABEL_ZH: Record<HudAnchorTag, string> = {
  "top-left": "左上",
  "top-right": "右上",
  "middle-left": "左中",
  "middle-right": "右中",
  "bottom-left": "左下",
  "bottom-right": "右下",
};

export default function SettingsPage({ onOpenOnboarding }: { onOpenOnboarding?: () => void }) {
  const {
    configBundle,
    refreshConfig,
    setConfigBundle,
    status,
    connected,
    sysInfo,
    applyPatch,
    changeMode,
    runControl,
    restartDaemon,
    theme,
    setTheme,
    changeLocale,
  } = useApp();
  const { t, locale } = useI18n();
  const toast = useToast();

  const cfg = configBundle?.config;
  const s = status?.settings;

  const currentMode = s?.mode ?? cfg?.control?.execution_mode ?? "standard";
  const currentAnchor: HudAnchorTag = s?.hud_anchor ?? cfg?.ui?.hud_anchor ?? "top-right";
  const currentHudStyle: HudStyleTag = s?.hud_style ?? cfg?.ui?.hud_style ?? "pill";

  const [hudScale, setHudScale] = useState(String(cfg?.ui?.hud_scale ?? 1.0));
  const [recDir, setRecDir] = useState(cfg?.recording?.output_dir ?? "");
  const [recLimit, setRecLimit] = useState(cfg?.recording?.max_disk_mb ? String(cfg.recording.max_disk_mb) : "");
  const [shotDir, setShotDir] = useState(cfg?.screenshots?.dir ?? "");
  const [budgetUsd, setBudgetUsd] = useState(
    cfg?.control?.max_session_micro_usd ? String(cfg.control.max_session_micro_usd / 1_000_000) : ""
  );
  const [timeoutSecs, setTimeoutSecs] = useState(
    cfg?.control?.model_timeout_secs ? String(cfg.control.model_timeout_secs) : ""
  );
  const [skins, setSkins] = useState<string[]>(["default"]);

  useEffect(() => {
    setHudScale(String(cfg?.ui?.hud_scale ?? 1.0));
    setRecDir(cfg?.recording?.output_dir ?? "");
    setRecLimit(cfg?.recording?.max_disk_mb ? String(cfg.recording.max_disk_mb) : "");
    setShotDir(cfg?.screenshots?.dir ?? "");
    setBudgetUsd(cfg?.control?.max_session_micro_usd ? String(cfg.control.max_session_micro_usd / 1_000_000) : "");
    setTimeoutSecs(cfg?.control?.model_timeout_secs ? String(cfg.control.model_timeout_secs) : "");
  }, [cfg]);

  useEffect(() => {
    api.listSkins().then((list) => {
      if (!list.includes("default")) list.unshift("default");
      setSkins(list);
    }).catch(() => {});
  }, []);

  // Raw TOML editor
  const [showRawEditor, setShowRawEditor] = useState(false);
  const [rawDraft, setRawDraft] = useState("");
  const [rawSaving, setRawSaving] = useState(false);
  const [rawError, setRawError] = useState<string | null>(null);

  useEffect(() => {
    if (showRawEditor && configBundle) {
      setRawDraft(configBundle.rawToml || defaultTemplateZh());
      setRawError(null);
    }
  }, [showRawEditor]);

  const saveRaw = async () => {
    setRawSaving(true);
    setRawError(null);
    try {
      const updated = await api.saveConfigRaw(rawDraft);
      setConfigBundle(updated);
      toast.success(
        locale === "zh-CN"
          ? "配置文件已通过校验并保存（原文件已备份为 .toml.bak）。"
          : "Configuration saved."
      );
    } catch (e: any) {
      const msg = String(e?.message ?? friendlyError(e, locale));
      setRawError(msg);
      toast.error(locale === "zh-CN" ? "配置校验未通过，请检查下方提示（文件未被修改）。" : msg);
    } finally {
      setRawSaving(false);
    }
  };

  const saveSimple = async (map: Record<string, unknown>, msg?: string) => {
    try {
      await api.updateConfigValues(map);
      await refreshConfig();
      toast.success(msg ?? (locale === "zh-CN" ? "已保存到配置文件。" : "Saved."));
    } catch (e) {
      toast.error(friendlyError(e, locale));
    }
  };

  return (
    <div className="p-6">
      <PageHeader
        title={t("nav.settings")}
        subtitle={
          locale === "zh-CN"
            ? "个性化界面语言、安全执行策略、悬浮窗外观、录屏与配置文件"
            : "Personalize language, safety modes, HUD appearance and recording"
        }
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Appearance & Language */}
        <div className="card p-5">
          <div className="section-title mb-4">
            <Palette size={15} className="text-brand-c" />
            {locale === "zh-CN" ? "外观与语言" : "Appearance & Language"}
          </div>

          <div className="space-y-4">
            <div>
              <div className="mb-2 flex items-center gap-2 text-xs font-medium">
                <Languages size={14} className="muted" />
                {locale === "zh-CN" ? "界面语言（同时应用于悬浮 HUD 与终端控制台）" : "Interface language"}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  className={`rounded-xl border p-3 text-left transition ${locale === "zh-CN" ? "border-brand-500/50 bg-brand-soft" : "card-hover"}`}
                  onClick={() => changeLocale("zh-CN")}
                >
                  <div className="flex items-center justify-between font-semibold text-[13px]">
                    <span>简体中文</span>
                    {locale === "zh-CN" && <Check size={14} className="text-brand-c" />}
                  </div>
                  <div className="mt-0.5 text-[11px] subtle">简体中文（默认推荐）</div>
                </button>
                <button
                  className={`rounded-xl border p-3 text-left transition ${locale === "en" ? "border-brand-500/50 bg-brand-soft" : "card-hover"}`}
                  onClick={() => changeLocale("en")}
                >
                  <div className="flex items-center justify-between font-semibold text-[13px]">
                    <span>English</span>
                    {locale === "en" && <Check size={14} className="text-brand-c" />}
                  </div>
                  <div className="mt-0.5 text-[11px] subtle">English (US)</div>
                </button>
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-medium">{locale === "zh-CN" ? "主题模式" : "Theme"}</div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  className={`rounded-xl border p-3 flex items-center gap-2.5 transition ${theme === "dark" ? "border-brand-500/50 bg-brand-soft" : "card-hover"}`}
                  onClick={() => setTheme("dark")}
                >
                  <Moon size={16} className="text-brand-c" />
                  <span className="text-xs font-semibold">{locale === "zh-CN" ? "深邃暗色（默认）" : "Dark"}</span>
                </button>
                <button
                  className={`rounded-xl border p-3 flex items-center gap-2.5 transition ${theme === "light" ? "border-brand-500/50 bg-brand-soft" : "card-hover"}`}
                  onClick={() => setTheme("light")}
                >
                  <Sun size={16} className="text-amber-c" />
                  <span className="text-xs font-semibold">{locale === "zh-CN" ? "清爽浅色" : "Light"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Safety execution mode */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="section-title">
              <Sparkles size={15} className="text-brand-c" />
              {locale === "zh-CN" ? "安全执行模式" : "Execution Mode"}
            </div>
            <ToneBadge tone="brand">{t(`mode.${currentMode}`)}</ToneBadge>
          </div>
          <div className="space-y-2">
            {MODE_ORDER.map((m) => {
              const active = currentMode === m;
              return (
                <button
                  key={m}
                  onClick={() => changeMode(m)}
                  className={`w-full rounded-xl border p-3 text-left transition ${active ? "border-brand-500/50" : "card-hover"}`}
                  style={active ? { background: "var(--accent-soft)", borderColor: "var(--accent-border)" } : undefined}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">
                      {modeLabel(m, locale)}
                      <span className="mono ml-2 text-[10px] subtle">{m}</span>
                    </span>
                    {active && <Check size={14} className="text-brand-c" />}
                  </div>
                  <p className="mt-1 text-[11px] muted leading-relaxed">{modeDesc(m, locale)}</p>
                </button>
              );
            })}
          </div>

          <div className="mt-4 border-t pt-3" style={{ borderColor: "var(--border)" }}>
            <div className="flex items-center justify-between gap-3 mb-2">
              <span className="text-xs">{locale === "zh-CN" ? "未知输入框焦点时的文字输入" : "Unknown text focus"}</span>
              <Select
                className="w-44"
                value={cfg?.control?.unknown_text_focus ?? "block"}
                onChange={(v) => saveSimple({ "control.unknown_text_focus": v }, locale === "zh-CN" ? "已保存，重启守护进程后生效。" : "Saved.")}
                options={[
                  { value: "block", label: locale === "zh-CN" ? "拦截（安全默认）" : "Block (default)" },
                  { value: "confirm", label: locale === "zh-CN" ? "转为本地确认" : "Require confirm" },
                ]}
              />
            </div>
            <Toggle
              label={locale === "zh-CN" ? "启用动作拦截策略" : "Action block"}
              desc={locale === "zh-CN" ? "启用后对模型动作执行额外拦截校验。" : "Enable extra action blocking checks."}
              checked={cfg?.control?.action_block_enabled ?? false}
              onChange={(v) => saveSimple({ "control.action_block_enabled": v }, locale === "zh-CN" ? "已保存，重启守护进程后生效。" : "Saved.")}
            />
          </div>
        </div>

        {/* HUD customization */}
        <div className="card p-5">
          <div className="section-title mb-4">
            <Monitor size={15} className="text-brand-c" />
            {locale === "zh-CN" ? "屏幕悬浮窗（HUD）" : "Overlay HUD"}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div>
              <div className="mb-2 text-xs muted">{locale === "zh-CN" ? "悬浮位置（点击屏幕示意图选择）" : "Anchor position"}</div>
              <div
                className="relative aspect-[16/10] w-full rounded-xl border overflow-hidden"
                style={{
                  background: "linear-gradient(135deg, var(--bg-input), var(--bg-elevated))",
                  borderColor: "var(--border-strong)",
                }}
              >
                <div className="absolute inset-0 flex items-center justify-center subtle text-[10px]">
                  Desktop
                </div>
                {(Object.keys(ANCHOR_POS) as HudAnchorTag[]).map((pos) => {
                  const active = currentAnchor === pos;
                  return (
                    <button
                      key={pos}
                      onClick={() => applyPatch({ hud_anchor: pos }, { "ui.hud_anchor": pos }, true).catch(() => {})}
                      className={`absolute ${ANCHOR_POS[pos]} rounded-md px-2 py-1 text-[10px] font-semibold border transition-all ${
                        active ? "shadow-glow" : "opacity-60 hover:opacity-100"
                      }`}
                      style={{
                        background: active ? "var(--accent)" : "var(--bg-card)",
                        color: active ? "#fff" : "var(--text)",
                        borderColor: active ? "var(--accent)" : "var(--border-strong)",
                      }}
                    >
                      {ANCHOR_LABEL_ZH[pos]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs muted">{locale === "zh-CN" ? "显示样式" : "HUD Style"}</label>
                <Select
                  className="w-full"
                  value={currentHudStyle}
                  onChange={(v) => applyPatch({ hud_style: v }, { "ui.hud_style": v }, true).catch(() => {})}
                  options={[
                    { value: "pill", label: locale === "zh-CN" ? "胶囊状态条（默认）" : "Pill" },
                    { value: "companion", label: locale === "zh-CN" ? "伙伴面板（带动画形象）" : "Companion" },
                    { value: "tray-only", label: locale === "zh-CN" ? "仅系统托盘图标" : "Tray only" },
                  ]}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs muted">{locale === "zh-CN" ? "伙伴皮肤" : "Companion skin"}</label>
                <Select
                  className="w-full"
                  value={s?.skin ?? cfg?.ui?.skin ?? "default"}
                  onChange={(v) => applyPatch({ skin: v }, { "ui.skin": v }, true).catch(() => {})}
                  options={skins.map((sk) => ({
                    value: sk,
                    label: sk === "default" ? (locale === "zh-CN" ? "默认形象" : "Default") : sk,
                  }))}
                />
              </div>
              <Toggle
                label={locale === "zh-CN" ? "鼠标移动轨迹动画" : "Motion trail"}
                checked={s?.motion_trail ?? cfg?.ui?.motion_trail ?? false}
                onChange={(v) => applyPatch({ motion_trail: v }, { "ui.motion_trail": v }, true).catch(() => {})}
              />
            </div>
          </div>

          <div className="mt-4 border-t pt-3 flex flex-wrap items-center gap-3" style={{ borderColor: "var(--border)" }}>
            <span className="text-xs muted shrink-0">{locale === "zh-CN" ? "HUD 缩放倍率" : "HUD scale"}</span>
            <input
              type="range"
              min="0.5"
              max="3"
              step="0.05"
              value={Number(hudScale) || 1}
              onChange={(e) => setHudScale(e.target.value)}
              className="flex-1 accent-[#EE5A36]"
            />
            <span className="mono text-xs font-semibold w-14 text-right">{Number(hudScale || 1).toFixed(2)}x</span>
            <button
              className="btn-secondary btn-sm"
              onClick={() => saveSimple({ "ui.hud_scale": Number(hudScale) || 1 }, locale === "zh-CN" ? "HUD 缩放已保存（当前会话即时缩放请重启守护进程）。" : "Saved.")}
            >
              <Save size={12} />
              {t("common.save")}
            </button>
          </div>
        </div>

        {/* Recording & Screenshots */}
        <div className="card p-5">
          <div className="section-title mb-4">
            <Video size={15} className="text-brand-c" />
            {locale === "zh-CN" ? "录屏与截图保存" : "Recording & Screenshots"}
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-medium">{locale === "zh-CN" ? "录屏保存目录" : "Recording output directory"}</label>
              <div className="flex gap-2">
                <input
                  className="input mono text-xs"
                  value={recDir}
                  onChange={(e) => setRecDir(e.target.value)}
                  placeholder={sysInfo?.recordingsDir ?? "默认使用数据目录下的 recordings 文件夹"}
                />
                <button
                  className="btn-secondary shrink-0"
                  onClick={() => saveSimple({ "recording.output_dir": recDir.trim() || null }, locale === "zh-CN" ? "录屏目录已保存，开始录制时自动生效。" : "Saved.")}
                >
                  {t("common.save")}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <Toggle
                  label={locale === "zh-CN" ? "录屏画面包含悬浮窗" : "Include HUD in recording"}
                  checked={cfg?.recording?.include_hud ?? true}
                  onChange={(v) => saveSimple({ "recording.include_hud": v })}
                />
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="mb-1 block text-xs muted">{locale === "zh-CN" ? "磁盘占用上限 (MB，空为不限)" : "Max disk MB"}</label>
                  <input
                    className="input mono text-xs py-1.5"
                    value={recLimit}
                    onChange={(e) => setRecLimit(e.target.value)}
                    placeholder="不限"
                  />
                </div>
                <button
                  className="btn-secondary btn-sm h-9"
                  onClick={() => {
                    const n = Number(recLimit);
                    saveSimple(
                      { "recording.max_disk_mb": recLimit.trim() && n > 0 ? Math.floor(n) : null },
                      locale === "zh-CN" ? "容量上限已保存。" : "Saved."
                    );
                  }}
                >
                  <Save size={12} />
                </button>
              </div>
            </div>

            <div className="border-t pt-3" style={{ borderColor: "var(--border)" }}>
              <label className="mb-1.5 block text-xs font-medium">
                {locale === "zh-CN" ? "静态截图保存目录（启用模型 save_screenshot 工具）" : "Still export directory"}
              </label>
              <div className="flex gap-2">
                <input
                  className="input mono text-xs"
                  value={shotDir}
                  onChange={(e) => setShotDir(e.target.value)}
                  placeholder={locale === "zh-CN" ? "留空则关闭静态截图导出（默认安全关闭）" : "Leave empty to disable"}
                />
                <button
                  className="btn-secondary shrink-0"
                  onClick={() => saveSimple({ "screenshots.dir": shotDir.trim() || null }, locale === "zh-CN" ? "截图目录已保存，重启守护进程后生效。" : "Saved.")}
                >
                  {t("common.save")}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] subtle leading-relaxed">
                {locale === "zh-CN"
                  ? "开启后模型每回合最多请求保存一张干净画面，每次保存都会在本地显示提示；逐步确认模式下需人工批准。"
                  : "Enables save_screenshot tool with local notices."}
              </p>
            </div>
          </div>
        </div>

        {/* Budget & Session */}
        <div className="card p-5">
          <div className="section-title mb-4">
            <Settings2 size={15} className="text-brand-c" />
            {locale === "zh-CN" ? "预算限制与会话管理" : "Budget & Session"}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium">{locale === "zh-CN" ? "模型单次响应超时（秒）" : "Model timeout (s)"}</label>
              <div className="flex gap-2">
                <input
                  className="input mono text-xs"
                  value={timeoutSecs}
                  onChange={(e) => setTimeoutSecs(e.target.value)}
                  placeholder="60"
                />
                <button
                  className="btn-secondary"
                  onClick={() => {
                    const n = Number(timeoutSecs);
                    saveSimple({ "control.model_timeout_secs": timeoutSecs.trim() && n > 0 ? Math.floor(n) : null }, locale === "zh-CN" ? "超时时间已保存（重启守护进程生效）。" : "Saved.");
                  }}
                >
                  <Save size={13} />
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium">{locale === "zh-CN" ? "单次会话费用上限（美元，可选）" : "Max session budget (USD)"}</label>
              <div className="flex gap-2">
                <input
                  className="input mono text-xs"
                  value={budgetUsd}
                  onChange={(e) => setBudgetUsd(e.target.value)}
                  placeholder="例如 1.00（不限则留空）"
                />
                <button
                  className="btn-secondary"
                  onClick={() => {
                    const n = Number(budgetUsd);
                    saveSimple(
                      { "control.max_session_micro_usd": budgetUsd.trim() && n > 0 ? Math.round(n * 1_000_000) : null },
                      locale === "zh-CN" ? "会话预算上限已保存（重启守护进程生效）。" : "Saved."
                    );
                  }}
                >
                  <Save size={13} />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 border-t pt-4 flex flex-wrap gap-2" style={{ borderColor: "var(--border)" }}>
            {onOpenOnboarding && (
              <button className="btn-secondary btn-sm" onClick={onOpenOnboarding}>
                <Compass size={13} />
                {locale === "zh-CN" ? "新手配置向导" : "Setup wizard"}
              </button>
            )}
            {sysInfo?.configDir && (
              <button className="btn-secondary btn-sm" onClick={() => api.openPath(sysInfo.configDir)}>
                <FolderOpen size={13} />
                {locale === "zh-CN" ? "打开配置目录" : "Open config folder"}
              </button>
            )}
            {sysInfo?.recordingsDir && (
              <button className="btn-secondary btn-sm" onClick={() => api.openPath(sysInfo.recordingsDir)}>
                <Video size={13} />
                {locale === "zh-CN" ? "打开录屏目录" : "Recordings folder"}
              </button>
            )}
            <button className="btn-secondary btn-sm" disabled={!connected} onClick={() => runControl("reset")}>
              <RotateCcw size={13} />
              {locale === "zh-CN" ? "重置会话" : "Reset session"}
            </button>
            <button className="btn-secondary btn-sm" disabled={!connected} onClick={() => restartDaemon().catch(() => {})}>
              <RefreshCw size={13} />
              {t("daemon.restart")}
            </button>
          </div>
        </div>

        {/* Advanced TOML editor */}
        <div className="card p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="section-title">
              <Code2 size={15} className="text-brand-c" />
              {locale === "zh-CN" ? "高级：直接编辑配置文件（deskdive.toml）" : "Advanced TOML editor"}
            </div>
            <div className="flex items-center gap-2">
              {configBundle?.path && (
                <button className="btn-secondary btn-sm" onClick={() => api.openPath(configBundle.path)}>
                  <FileCode2 size={13} />
                  {locale === "zh-CN" ? "在外部编辑器中打开" : "Open externally"}
                </button>
              )}
              <button className="btn-secondary btn-sm" onClick={() => setShowRawEditor((v) => !v)}>
                {showRawEditor ? t("common.collapse") : t("common.expand")}
              </button>
            </div>
          </div>

          {showRawEditor && (
            <div className="mt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs muted">
                <span className="mono">{configBundle?.path}</span>
                <div className="flex items-center gap-2">
                  <button className="btn-ghost btn-sm text-xs" onClick={() => setRawDraft(defaultTemplateZh())}>
                    {locale === "zh-CN" ? "填入中文注释模板（仅填入文本框）" : "Load template"}
                  </button>
                  <button className="btn-primary btn-sm" onClick={saveRaw} disabled={rawSaving}>
                    <Save size={12} />
                    {locale === "zh-CN" ? "校验并保存" : "Validate & save"}
                  </button>
                </div>
              </div>
              <textarea
                value={rawDraft}
                onChange={(e) => setRawDraft(e.target.value)}
                className="input mono text-xs leading-relaxed h-80 resize-y select-text"
                spellCheck={false}
              />
              {rawError && (
                <div className="mt-2 rounded-xl bg-red-soft p-3 text-xs break-words select-text">{rawError}</div>
              )}
              <p className="mt-2 text-[11px] subtle">
                {locale === "zh-CN"
                  ? "保存前会自动进行完整结构与参数校验；不合法的 TOML 绝不会写入磁盘。修改后需重启守护进程以加载全部参数。"
                  : "Validated before writing. Existing file is backed up to .toml.bak."}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function defaultTemplateZh(): string {
  return `# DeskDive 配置文件（格式版本 1）
# API Key 建议在「模型与路由 -> API 密钥管理」中保存，不要直接写进本文件。
version = 1

[providers.shared]
kind = "deepseek-chat"
endpoint = "https://api.deepseek.com"
api_key_env = "DEEPSEEK_API_KEY"
thinking = false

[routing]
speech = "disabled"               # disabled / passthrough / whisper 供应商名
brain = { provider = "shared", model = "deepseek-chat" }
decide = "local"
motor = "direct"
verify = "os"

[control]
execution_mode = "standard"        # standard / step_confirm / dry_run / guide
pacing = "standard"                # calm / standard / fast
model_timeout_secs = 60

[ui]
locale = "zh-CN"
hud_style = "pill"                 # pill / companion / tray-only
hud_anchor = "top-right"
hud_scale = 1.0
motion_trail = true
`;
}
