import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  CornerUpLeft,
  Cpu,
  Eraser,
  Globe,
  Info,
  Layers,
  Loader2,
  Monitor,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Spline,
  Terminal,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { api, fmtDurationMs, fmtTime } from "../api";
import { friendlyError, modeLabel, outcomeLabel, pauseCauseText, stateLabel, useI18n } from "../i18n";
import { ChatItem, useApp } from "../context/AppContext";
import { CopyButton, LogoMark, Select, ToneBadge, useToast } from "../components/Primitives";
import type { ExecutionModeTag, HudStyleTag, ScreenPreview } from "../types";

const MODES: ExecutionModeTag[] = ["standard", "step_confirm", "dry_run", "guide"];

export default function ConsolePage() {
  const {
    status,
    connected,
    daemonBusy,
    startDaemon,
    restartDaemon,
    runControl,
    changeMode,
    applyPatch,
    chatItems,
    sendText,
    clearChat,
    chatSending,
    setPage,
    needsRestartHint,
    setNeedsRestartHint,
  } = useApp();
  const { t, locale } = useI18n();
  const toast = useToast();

  const [draft, setDraft] = useState("");
  const [panelOpen, setPanelOpen] = useState(true);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickBottomRef = useRef(true);

  const s = status?.settings;
  const sessionState = status?.session?.state ?? "ready";
  const busySession =
    sessionState === "running" ||
    sessionState === "reviewing" ||
    sessionState === "editing";

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 48), 160)}px`;
  }, [draft]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [chatItems]);

  const handleSend = useCallback(async () => {
    const text = draft.trim();
    if (!text || chatSending) return;
    setDraft("");
    stickBottomRef.current = true;
    await sendText(text);
    taRef.current?.focus();
  }, [draft, chatSending, sendText]);

  const presets = [
    {
      icon: Terminal,
      title: locale === "zh-CN" ? "记事本写待办" : "Write a todo list",
      prompt:
        locale === "zh-CN"
          ? "帮我打开记事本，输入一份包含三项重要工作的今日待办清单。"
          : "Open Notepad and type a short three-item todo list for today.",
    },
    {
      icon: Globe,
      title: locale === "zh-CN" ? "浏览器搜索资料" : "Search the web",
      prompt:
        locale === "zh-CN"
          ? "打开默认浏览器，搜索 DeskDive GitHub 并告诉我它的主要功能。"
          : "Open the browser, search for DeskDive GitHub and summarize what it does.",
    },
    {
      icon: Layers,
      title: locale === "zh-CN" ? "整理下载目录" : "Inspect Downloads",
      prompt:
        locale === "zh-CN"
          ? "打开文件资源管理器的「下载」文件夹，告诉我里面最近有哪些文件。"
          : "Open the Downloads folder in File Explorer and list recent files.",
    },
    {
      icon: Sparkles,
      title: locale === "zh-CN" ? "计算器算数" : "Calculate",
      prompt:
        locale === "zh-CN"
          ? "打开系统计算器，计算 128 乘以 46，然后告诉我结果。"
          : "Open Calculator, compute 128 times 46 and tell me the result.",
    },
    {
      icon: Cpu,
      title: locale === "zh-CN" ? "了解当前桌面" : "Describe desktop",
      prompt:
        locale === "zh-CN"
          ? "看看我当前屏幕上打开了什么窗口，简单总结一下我正在做什么。"
          : "Observe my current screen and briefly tell me what apps are open.",
    },
    {
      icon: ShieldCheck,
      title: locale === "zh-CN" ? "打开系统设置" : "Open settings",
      prompt:
        locale === "zh-CN"
          ? "帮我打开 Windows 系统的「显示设置」页面。"
          : "Open Windows Display Settings for me.",
    },
  ];

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-4 pb-3">
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-[19px] font-semibold tracking-tight">{t("nav.console")}</h1>
              {connected && (
                <ToneBadge tone="blue">
                  {status?.active_route ? (
                    <span className="mono">{status.active_route}</span>
                  ) : locale === "zh-CN" ? "本地监督模式" : "Local supervisor"}
                </ToneBadge>
              )}
            </div>
            <p className="mt-0.5 text-[11.5px] muted">
              {locale === "zh-CN"
                ? "文字指令驱动桌面操作，实时观察执行过程与屏幕画面"
                : "Drive desktop actions by text and watch execution live"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Execution mode segmented control */}
          <div
            className="flex items-center rounded-xl border p-1"
            style={{ background: "var(--bg-input)", borderColor: "var(--border)" }}
          >
            {MODES.map((m) => {
              const active = (s?.mode ?? "standard") === m;
              return (
                <button
                  key={m}
                  onClick={() => changeMode(m)}
                  title={modeLabel(m, locale)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                    active ? "" : "muted hover:text-[var(--text)]"
                  }`}
                  style={active ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}
                >
                  {t(`mode.${m}`)}
                </button>
              );
            })}
          </div>

          <button
            className="btn-secondary btn-sm"
            onClick={() => setPanelOpen((v) => !v)}
            title={panelOpen ? (locale === "zh-CN" ? "收起右侧面板" : "Hide panel") : locale === "zh-CN" ? "展开屏幕预览面板" : "Show panel"}
          >
            {panelOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
            <span>{locale === "zh-CN" ? "屏幕与面板" : "Panel"}</span>
          </button>
        </div>
      </div>

      {/* Banners */}
      <div className="space-y-2.5 px-6">
        {!connected && (
          <div
            className="card flex flex-wrap items-center justify-between gap-3 border-l-4 px-4 py-3"
            style={{ borderLeftColor: "var(--accent)" }}
          >
            <div className="flex items-center gap-3">
              <div className="rounded-xl p-2 bg-brand-soft">
                <PowerIcon />
              </div>
              <div>
                <div className="text-[13px] font-semibold">
                  {locale === "zh-CN" ? "DeskDive 守护进程尚未启动" : "Daemon is not running"}
                </div>
                <div className="mt-0.5 text-xs muted">
                  {locale === "zh-CN"
                    ? "启动常驻守护进程后即可接收指令、显示屏幕悬浮 HUD 并执行桌面操作。关闭本窗口不会关闭守护进程。"
                    : "Start the resident daemon to enable desktop control, HUD and input monitoring."}
                </div>
              </div>
            </div>
            <button
              className="btn-primary"
              disabled={daemonBusy !== null}
              onClick={() => startDaemon().catch(() => {})}
            >
              {daemonBusy === "start" ? <Loader2 size={15} className="animate-spin" /> : <Play size={14} />}
              {daemonBusy === "start" ? t("daemon.starting") : t("daemon.start")}
            </button>
          </div>
        )}

        {needsRestartHint && connected && (
          <div className="card flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              <RefreshCw size={14} className="text-amber-c" />
              <span>
                {locale === "zh-CN"
                  ? "模型供应商或角色路由配置已更新，重启守护进程后生效。"
                  : "Model routing changed. Restart the daemon to apply."}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button className="btn-ghost btn-sm" onClick={() => setNeedsRestartHint(false)}>
                {t("common.close")}
              </button>
              <button className="btn-primary btn-sm" onClick={() => restartDaemon().catch(() => {})}>
                {t("daemon.restart")}
              </button>
            </div>
          </div>
        )}

        {(sessionState === "reviewing" || status?.permission_pending) && (
          <div
            className="rounded-2xl border p-3.5 animate-fade-up"
            style={{
              background: "var(--amber-soft)",
              borderColor: "rgba(251, 191, 36, 0.38)",
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <ShieldAlert size={20} className="mt-0.5 shrink-0 text-amber-c" />
                <div>
                  <div className="text-[13.5px] font-semibold">
                    {locale === "zh-CN" ? "高危操作等待你的本地确认" : "High-risk action awaiting confirmation"}
                    {status?.session?.review_id != null && (
                      <span className="mono ml-2 text-xs muted">#{status.session.review_id}</span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed muted max-w-3xl">
                    {locale === "zh-CN"
                      ? "出于安全设计，外部窗口与程序无法代替你批准高危动作。请查看屏幕上的 DeskDive 悬浮确认卡片，亲自点击「确认执行」或「取消」（或将鼠标移向桌面即可接管并取消）。"
                      : "For your safety, external apps cannot approve high-risk actions. Click Confirm or Cancel on the on-screen DeskDive HUD card."}
                  </p>
                </div>
              </div>
              <button className="btn-danger btn-sm" onClick={() => runControl("stop")}>
                <Square size={12} fill="currentColor" />
                {locale === "zh-CN" ? "立即停止" : "Stop now"}
              </button>
            </div>
          </div>
        )}

        {sessionState === "paused" && (
          <div
            className="card flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-l-4"
            style={{ borderLeftColor: "var(--blue)" }}
          >
            <div className="flex items-start gap-2.5">
              <Pause size={16} className="mt-0.5 text-blue-c" />
              <div>
                <div className="text-[13px] font-semibold">{stateLabel("paused", locale)}</div>
                <div className="text-xs muted mt-0.5">
                  {pauseCauseText(status?.session?.pause_cause, locale)}
                </div>
              </div>
            </div>
            <button className="btn-primary btn-sm" onClick={() => runControl("resume")}>
              <Play size={13} />
              {locale === "zh-CN" ? "恢复执行" : "Resume"}
            </button>
          </div>
        )}
      </div>

      {/* Main workspace split */}
      <div className="flex min-h-0 flex-1 gap-4 px-6 pt-3 pb-4">
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Timeline */}
          <div
            ref={scrollRef}
            onScroll={onScroll}
            className="flex-1 overflow-y-auto rounded-2xl pr-2 pl-0.5"
          >
            {chatItems.length === 0 ? (
              <div className="mx-auto flex max-w-3xl flex-col items-center pt-4 pb-6">
                <LogoMark size={56} glow />
                <h2 className="mt-4 text-xl font-semibold tracking-tight">
                  {locale === "zh-CN" ? "你好，我是 DeskDive" : "Hello, I'm DeskDive"}
                </h2>
                <p className="mt-1.5 text-center text-xs muted max-w-lg leading-relaxed">
                  {locale === "zh-CN"
                    ? "用自然语言告诉我你想在电脑上完成什么。我会观察屏幕、规划步骤并安全地执行键鼠操作，高危步骤始终由你把关。"
                    : "Tell me what to do on your computer. I observe the screen, plan steps and act safely."}
                </p>

                <div className="mt-6 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {presets.map((p) => {
                    const Icon = p.icon;
                    return (
                      <button
                        key={p.title}
                        onClick={() => {
                          setDraft(p.prompt);
                          taRef.current?.focus();
                        }}
                        className="card card-hover group flex flex-col items-start p-3.5 text-left"
                      >
                        <div className="flex w-full items-center justify-between">
                          <div className="rounded-lg p-1.5 bg-brand-soft">
                            <Icon size={15} />
                          </div>
                          <CornerUpLeft
                            size={13}
                            className="subtle opacity-0 group-hover:opacity-100 transition-opacity"
                          />
                        </div>
                        <div className="mt-2.5 text-[12.5px] font-semibold">{p.title}</div>
                        <div className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed muted">
                          {p.prompt}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-[11px] muted">
                  <span className="badge bg-[var(--bg-card)] border" style={{ borderColor: "var(--border)" }}>
                    <ShieldCheck size={12} className="text-green-c" />
                    {locale === "zh-CN" ? "移动鼠标立即接管" : "Mouse takeover"}
                  </span>
                  <span className="badge bg-[var(--bg-card)] border" style={{ borderColor: "var(--border)" }}>
                    <ShieldAlert size={12} className="text-amber-c" />
                    {locale === "zh-CN" ? "高危操作本地确认" : "Local confirmation"}
                  </span>
                  <span className="badge bg-[var(--bg-card)] border" style={{ borderColor: "var(--border)" }}>
                    <Zap size={12} className="text-blue-c" />
                    {locale === "zh-CN" ? "双击 Esc 立即急停" : "Double-Esc stop"}
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-4 py-2">
                {chatItems.map((item) => (
                  <ChatBubble key={item.id} item={item} />
                ))}
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="mt-2">
            <div
              className="rounded-2xl border transition-all focus-within:border-brand-500/50 focus-within:ring-4 focus-within:ring-brand-500/10"
              style={{
                background: "var(--bg-card)",
                borderColor: "var(--border-strong)",
              }}
            >
              <textarea
                ref={taRef}
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing &&
                    (e.nativeEvent as any).keyCode !== 229
                  ) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={
                  locale === "zh-CN"
                    ? "给 DeskDive 下达指令… 例如：打开记事本写一份周报大纲"
                    : "Ask DeskDive to do something on your desktop…"
                }
                className="w-full resize-none bg-transparent px-4 pt-3 pb-1 text-[13.5px] leading-relaxed focus:outline-none"
                style={{ color: "var(--text)", minHeight: 48 }}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5">
                <div className="flex items-center gap-1.5">
                  <Select
                    className="w-[96px]"
                    value={s?.pacing ?? "standard"}
                    onChange={(v) => {
                      applyPatch({ pacing: v }, { "control.pacing": v }, true).catch(() => {});
                    }}
                    options={[
                      { value: "calm", label: t("pacing.calm") },
                      { value: "standard", label: t("pacing.standard") },
                      { value: "fast", label: t("pacing.fast") },
                    ]}
                  />
                  <button
                    className={`btn-ghost btn-sm h-9 w-9 px-0 ${s?.muted ? "text-amber-c" : ""}`}
                    title={
                      s?.muted
                        ? locale === "zh-CN" ? "麦克风已静音（点击取消静音）" : "Unmute microphone"
                        : locale === "zh-CN" ? "麦克风静音" : "Mute microphone"
                    }
                    onClick={() => {
                      applyPatch({ muted: !(s?.muted ?? false) }, undefined, true).catch((e) => {
                        toast.warning(friendlyError(e, locale));
                      });
                    }}
                  >
                    {s?.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                  </button>
                  <button
                    className={`btn-ghost btn-sm h-9 w-9 px-0 ${s?.motion_trail ? "text-brand-c" : ""}`}
                    title={locale === "zh-CN" ? "鼠标移动轨迹线" : "Mouse motion trail"}
                    onClick={() => {
                      applyPatch(
                        { motion_trail: !(s?.motion_trail ?? false) },
                        { "ui.motion_trail": !(s?.motion_trail ?? false) },
                        true
                      ).catch(() => {});
                    }}
                  >
                    <Spline size={16} />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {chatItems.length > 0 && (
                    <button
                      className="btn-ghost btn-sm h-9 w-9 px-0"
                      title={locale === "zh-CN" ? "清空本地聊天记录（不影响后台会话）" : "Clear local chat"}
                      onClick={clearChat}
                    >
                      <Eraser size={15} />
                    </button>
                  )}
                  {connected && (
                    <button
                      className="btn-ghost btn-sm h-9 w-9 px-0"
                      title={locale === "zh-CN" ? "重置会话上下文（清空模型记忆）" : "Reset session context"}
                      onClick={() => runControl("reset")}
                    >
                      <RotateCcw size={14} />
                    </button>
                  )}
                  {busySession && connected && (
                    <>
                      {sessionState === "running" && (
                        <button
                          className="btn-secondary btn-sm h-9"
                          onClick={() => runControl("pause")}
                        >
                          <Pause size={13} />
                          {locale === "zh-CN" ? "暂停" : "Pause"}
                        </button>
                      )}
                      <button className="btn-danger btn-sm h-9" onClick={() => runControl("stop")}>
                        <Square size={12} fill="currentColor" />
                        {locale === "zh-CN" ? "停止" : "Stop"}
                      </button>
                    </>
                  )}
                  <button
                    className="btn-primary h-9 px-4"
                    disabled={!draft.trim() || !connected || chatSending || busySession}
                    title={
                      !connected
                        ? locale === "zh-CN" ? "请先启动守护进程" : "Start daemon first"
                        : busySession
                        ? locale === "zh-CN" ? "当前有任务正在执行" : "Task running"
                        : locale === "zh-CN" ? "发送指令（Enter）" : "Send"
                    }
                    onClick={handleSend}
                  >
                    {chatSending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                    <span>{locale === "zh-CN" ? "发送" : "Send"}</span>
                  </button>
                </div>
              </div>
            </div>
            <p className="mt-1.5 text-center text-[10.5px] subtle">
              {locale === "zh-CN"
                ? "Enter 发送 · Shift+Enter 换行 · AI 每回合自动获取最新屏幕画面 · 快捷键急停：连续双击 Esc"
                : "Enter to send · Shift+Enter for newline · Double-Esc to stop immediately"}
            </p>
          </div>
        </div>

        {panelOpen && (
          <div className="flex w-[350px] shrink-0 flex-col gap-3.5 overflow-y-auto pr-0.5 xl:w-[375px]">
            <ScreenPreviewCard connected={connected} toast={toast} locale={locale} />
            <QuickControlCard
              connected={connected}
              applyPatch={applyPatch}
              toast={toast}
              locale={locale}
              status={status}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function PowerIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-brand-c">
      <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
      <line x1="12" x2="12" y1="2" y2="12" />
    </svg>
  );
}

function ChatBubble({ item }: { item: ChatItem }) {
  const { locale } = useI18n();
  if (item.type === "user") {
    return (
      <div className="flex flex-col items-end animate-fade-up">
        <div
          className="max-w-[80%] rounded-2xl rounded-br-md border px-4 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words"
          style={{
            background: "var(--accent-soft)",
            borderColor: "var(--accent-border)",
            userSelect: "text",
          }}
        >
          {item.text}
        </div>
        <div className="mt-1 pr-1 text-[10px] subtle">{fmtTime(item.ts)}</div>
      </div>
    );
  }
  if (item.type === "notice") {
    const Icon =
      item.tone === "warn"
        ? AlertTriangle
        : item.tone === "error"
        ? AlertCircle
        : item.tone === "success"
        ? CheckCircle2
        : Info;
    const color =
      item.tone === "warn"
        ? "var(--amber)"
        : item.tone === "error"
        ? "var(--red)"
        : item.tone === "success"
        ? "var(--green)"
        : "var(--blue)";
    return (
      <div className="flex justify-center py-0.5 animate-fade-up">
        <div
          className="inline-flex max-w-[90%] items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px]"
          style={{
            borderColor: "var(--border)",
            background: "var(--bg-card)",
            color: "var(--text-muted)",
          }}
        >
          <Icon size={12} style={{ color }} className="shrink-0" />
          <span>{item.text}</span>
        </div>
      </div>
    );
  }

  const out = item.outcome ? outcomeLabel(item.outcome, locale) : null;
  return (
    <div className="flex items-start gap-3 animate-fade-up">
      <div className="pt-1">
        <LogoMark size={30} />
      </div>
      <div
        className="min-w-0 flex-1 max-w-[88%] rounded-2xl rounded-tl-md border px-4 py-3"
        style={{
          background: "var(--bg-card)",
          borderColor: item.error ? "rgba(248,113,113,0.35)" : "var(--border)",
        }}
      >
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold">DeskDive</span>
            {item.external && (
              <span className="badge bg-[var(--bg-elevated)] muted text-[10px]">
                {locale === "zh-CN" ? "语音 / 外部指令" : "Voice / external"}
              </span>
            )}
            {item.streaming ? (
              <ToneBadge tone="brand" dot>
                {locale === "zh-CN" ? "正在执行" : "Running"}
              </ToneBadge>
            ) : item.error ? (
              <ToneBadge tone="red">{locale === "zh-CN" ? "执行出错" : "Error"}</ToneBadge>
            ) : out ? (
              <ToneBadge tone={out.tone}>{out.text}</ToneBadge>
            ) : (
              <ToneBadge tone="muted">{locale === "zh-CN" ? "已响应" : "Responded"}</ToneBadge>
            )}
          </div>
          <div className="flex items-center gap-2 text-[10.5px] subtle">
            {item.endedAt && (
              <span>用时 {fmtDurationMs(Math.max(0, item.endedAt - item.ts))}</span>
            )}
            <span>{fmtTime(item.ts)}</span>
          </div>
        </div>

        {item.text ? (
          <div
            className="whitespace-pre-wrap break-words text-[13.5px] leading-[1.75]"
            style={{ userSelect: "text" }}
          >
            {item.text}
            {item.streaming && <span className="stream-caret" />}
          </div>
        ) : item.streaming ? (
          <div className="flex items-center gap-2 py-1 text-xs muted">
            <Loader2 size={13} className="animate-spin text-brand-c" />
            <span>{locale === "zh-CN" ? "正在观察屏幕并思考规划…" : "Observing screen and planning…"}</span>
          </div>
        ) : !item.error ? (
          <div className="text-xs muted">
            {item.outcome === "completed"
              ? locale === "zh-CN" ? "操作已执行完成（该模型未返回额外文字说明）。" : "Action completed."
              : locale === "zh-CN" ? "本回合已结束。" : "Turn ended."}
          </div>
        ) : null}

        {item.error && (
          <div
            className="mt-2.5 flex items-start gap-2 rounded-xl p-3 text-xs leading-relaxed bg-red-soft"
            style={{ userSelect: "text" }}
          >
            <AlertCircle size={14} className="mt-0.5 shrink-0 text-red-c" />
            <span className="break-words">{item.error}</span>
          </div>
        )}

        {item.text && !item.streaming && (
          <div className="mt-2 flex justify-end opacity-70 hover:opacity-100 transition">
            <CopyButton text={item.text} small label="" />
          </div>
        )}
      </div>
    </div>
  );
}

function ScreenPreviewCard({
  connected,
  toast,
  locale,
}: {
  connected: boolean;
  toast: any;
  locale: string;
}) {
  const [preview, setPreview] = useState<ScreenPreview | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [auto, setAuto] = useState(false);
  const [monitorId, setMonitorId] = useState<string>("");
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const capturingRef = useRef(false);
  const autoTriedRef = useRef(false);

  const capture = useCallback(
    async (silent = false) => {
      if (capturingRef.current) return;
      capturingRef.current = true;
      setCapturing(true);
      try {
        const p = await api.observeScreen(monitorId || null, 1280);
        setPreview(p);
        setErrMsg(null);
      } catch (e) {
        const msg = friendlyError(e, locale === "en" ? "en" : "zh-CN");
        setErrMsg(msg);
        if (!silent) toast.warning(msg);
      } finally {
        capturingRef.current = false;
        setCapturing(false);
      }
    },
    [monitorId, toast, locale]
  );

  useEffect(() => {
    if (connected && !autoTriedRef.current) {
      autoTriedRef.current = true;
      capture(true);
    }
    if (!connected) {
      autoTriedRef.current = false;
    }
  }, [connected, capture]);

  useEffect(() => {
    if (!auto || !connected) return;
    const id = window.setInterval(() => capture(true), 3000);
    return () => window.clearInterval(id);
  }, [auto, connected, capture]);

  const monitors = preview?.monitors ?? [];
  const aw = preview?.activeWindow;

  return (
    <div className="card p-3.5">
      <div className="flex items-center justify-between">
        <div className="section-title">
          <Monitor size={15} className="text-brand-c" />
          {locale === "zh-CN" ? "实时屏幕预览" : "Live Screen"}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            className={`btn-ghost btn-sm h-7 px-2 text-[11px] ${auto ? "text-brand-c bg-brand-soft" : ""}`}
            onClick={() => setAuto((v) => !v)}
            disabled={!connected}
            title={locale === "zh-CN" ? "每 3 秒自动刷新屏幕预览" : "Auto refresh every 3s"}
          >
            <RefreshCw size={11} className={auto && capturing ? "animate-spin" : ""} />
            3s
          </button>
          <button
            className="btn-secondary btn-sm h-7 px-2"
            onClick={() => capture(false)}
            disabled={!connected || capturing}
            title={locale === "zh-CN" ? "立即截取屏幕" : "Capture now"}
          >
            <RefreshCw size={12} className={capturing ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {monitors.length > 0 && (
        <div className="mt-2.5">
          <Select
            className="w-full"
            value={monitorId}
            onChange={setMonitorId}
            options={[
              { value: "", label: locale === "zh-CN" ? "全部显示器（虚拟桌面）" : "All monitors" },
              ...monitors.map((m, i) => ({
                value: m.id,
                label: `显示器 ${i + 1}${m.primary ? "（主屏）" : ""} · ${m.bounds.width}×${m.bounds.height}`,
              })),
            ]}
          />
        </div>
      )}

      <div
        className="relative mt-2.5 flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-xl border"
        style={{ background: "#07090D", borderColor: "var(--border)" }}
      >
        {preview ? (
          <>
            <img
              src={preview.dataUrl}
              alt="Screen preview"
              className="h-full w-full object-contain"
              draggable={false}
            />
            {preview.pointer && (
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${preview.pointer.point.x * 100}%`,
                  top: `${preview.pointer.point.y * 100}%`,
                }}
              >
                <div className="h-4 w-4 rounded-full border-2 border-brand-400 bg-brand-500/30 shadow" />
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 px-4 text-center">
            <Monitor size={24} className="text-slate-500" />
            <p className="text-[11.5px] text-slate-400 leading-relaxed">
              {!connected
                ? locale === "zh-CN" ? "启动守护进程后可预览屏幕画面" : "Start daemon to preview"
                : errMsg ?? locale === "zh-CN" ? "点击右上角刷新按钮截取当前屏幕" : "Click refresh to capture"}
            </p>
          </div>
        )}
      </div>

      <div className="mt-2.5 space-y-1 text-[11px] muted">
        <div className="flex items-center justify-between">
          <span>
            {preview
              ? `${preview.bounds.width} × ${preview.bounds.height}`
              : "—"}
          </span>
          {preview && <span className="mono subtle">#{preview.observationId}</span>}
        </div>
        <div className="flex items-start gap-1.5">
          <MousePointer2 size={11} className="mt-0.5 shrink-0 subtle" />
          <span className="truncate" title={aw ? `${aw.app ? `${aw.app} — ` : ""}${aw.title}` : undefined}>
            {aw
              ? `${aw.app ? `${aw.app} · ` : ""}${aw.title}`
              : locale === "zh-CN" ? "活动窗口将在截屏后显示" : "Active window"}
          </span>
        </div>
      </div>
      <p className="mt-2 border-t pt-2 text-[10px] subtle leading-relaxed" style={{ borderColor: "var(--border)" }}>
        {locale === "zh-CN"
          ? "提示：截屏时已自动排除 DeskDive 自身悬浮窗，不会干扰画面。"
          : "DeskDive overlays are excluded from captures."}
      </p>
    </div>
  );
}

function QuickControlCard({
  connected,
  applyPatch,
  toast,
  locale,
  status,
}: {
  connected: boolean;
  applyPatch: any;
  toast: any;
  locale: string;
  status: any;
}) {
  const { t } = useI18n();
  const s = status?.settings;
  const rec = status?.recording;
  const recActive =
    rec?.state === "recording" || rec?.state === "protected_paused" || rec?.state === "stopping";
  const [recBusy, setRecBusy] = useState(false);

  const fmtElapsed = (secs?: number) => {
    const sec = secs ?? 0;
    const m = Math.floor(sec / 60);
    const r = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  };

  const toggleRecord = async () => {
    setRecBusy(true);
    try {
      await api.recordControl(recActive ? "stop" : "start");
      toast.success(
        recActive
          ? locale === "zh-CN" ? "录屏已停止，文件已保存" : "Recording stopped"
          : locale === "zh-CN" ? "已开始录制屏幕" : "Recording started"
      );
      // Status poll refreshes shortly.
    } catch (e) {
      toast.error(friendlyError(e, locale === "en" ? "en" : "zh-CN"));
    } finally {
      setRecBusy(false);
    }
  };

  return (
    <div className="card p-3.5">
      <div className="section-title mb-3">
        <Zap size={15} className="text-brand-c" />
        {locale === "zh-CN" ? "快捷控制" : "Quick Controls"}
      </div>

      <div className="space-y-3">
        <div>
          <div className="mb-1.5 text-xs muted">{locale === "zh-CN" ? "操作节奏" : "Pacing"}</div>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-input)] p-1 border" style={{ borderColor: "var(--border)" }}>
            {(["calm", "standard", "fast"] as const).map((p) => {
              const active = (s?.pacing ?? "standard") === p;
              return (
                <button
                  key={p}
                  onClick={() => applyPatch({ pacing: p }, { "control.pacing": p }, true).catch(() => {})}
                  className={`rounded-lg py-1.5 text-xs font-medium transition ${active ? "" : "muted"}`}
                  style={active ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}
                >
                  {t(`pacing.${p}`)}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-xs muted">{locale === "zh-CN" ? "悬浮窗样式" : "HUD Style"}</div>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-input)] p-1 border" style={{ borderColor: "var(--border)" }}>
            {(
              [
                ["pill", locale === "zh-CN" ? "胶囊" : "Pill"],
                ["companion", locale === "zh-CN" ? "伙伴" : "Buddy"],
                ["tray-only", locale === "zh-CN" ? "托盘" : "Tray"],
              ] as Array<[HudStyleTag, string]>
            ).map(([v, label]) => {
              const active = (s?.hud_style ?? "pill") === v;
              return (
                <button
                  key={v}
                  onClick={() => applyPatch({ hud_style: v }, { "ui.hud_style": v }, true).catch(() => {})}
                  className={`rounded-lg py-1.5 text-xs font-medium transition ${active ? "" : "muted"}`}
                  style={active ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="divider" />

        <div className="space-y-1">
          <div className="flex items-center justify-between py-1">
            <span className="text-xs">{locale === "zh-CN" ? "鼠标轨迹动画" : "Motion trail"}</span>
            <button
              className={`h-5 w-9 rounded-full transition ${s?.motion_trail ? "bg-brand-500" : "bg-[var(--border-strong)]"}`}
              onClick={() =>
                applyPatch(
                  { motion_trail: !(s?.motion_trail ?? false) },
                  { "ui.motion_trail": !(s?.motion_trail ?? false) },
                  true
                ).catch(() => {})
              }
            >
              <div
                className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
                  s?.motion_trail ? "translate-x-[19px]" : "translate-x-[2px]"
                }`}
              />
            </button>
          </div>
        </div>

        <div className="divider" />

        <div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  recActive ? "bg-red-500 animate-pulse-dot" : "bg-gray-500"
                }`}
              />
              <span className="text-xs font-medium">
                {recActive
                  ? `${locale === "zh-CN" ? "正在录制" : "Recording"} ${fmtElapsed(rec?.elapsed_secs)}`
                  : rec?.state === "unavailable"
                  ? locale === "zh-CN" ? "录屏不可用" : "Unavailable"
                  : locale === "zh-CN" ? "屏幕录制" : "Screen recording"}
              </span>
            </div>
            <button
              className={recActive ? "btn-danger btn-sm" : "btn-secondary btn-sm"}
              disabled={!connected || recBusy || rec?.state === "unavailable"}
              onClick={toggleRecord}
            >
              {recActive ? (
                <>
                  <Square size={11} fill="currentColor" />
                  {locale === "zh-CN" ? "停止" : "Stop"}
                </>
              ) : (
                <>
                  <span className="h-2 w-2 rounded-full bg-red-500" />
                  {locale === "zh-CN" ? "开始录屏" : "Record"}
                </>
              )}
            </button>
          </div>
          {rec?.last_file && (
            <button
              onClick={() => api.openPath(rec.last_file!).catch(() => {})}
              className="mt-2 block w-full truncate text-left mono text-[10.5px] text-blue-c hover:underline"
              title={rec.last_file}
            >
              {rec.last_file}
            </button>
          )}
          {rec?.error_detail && (
            <p className="mt-1.5 text-[11px] text-red-c">{rec.error_detail}</p>
          )}
        </div>
      </div>
    </div>
  );
}
