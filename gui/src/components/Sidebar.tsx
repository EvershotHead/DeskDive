import React, { useState } from "react";
import {
  Activity,
  BarChart3,
  Blocks,
  Cpu,
  LayoutDashboard,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Square,
} from "lucide-react";
import { PageKey, useApp } from "../context/AppContext";
import { modeLabel, stateLabel, useI18n } from "../i18n";
import { ToneBadge } from "./Primitives";

export default function Sidebar() {
  const { page, setPage, status, connected, runControl } = useApp();
  const { t, locale } = useI18n();
  const [collapsed, setCollapsed] = useState(false);

  const nav: Array<{ key: PageKey; icon: any; label: string }> = [
    { key: "console", icon: LayoutDashboard, label: t("nav.console") },
    { key: "models", icon: Cpu, label: t("nav.models") },
    { key: "activity", icon: BarChart3, label: t("nav.activity") },
    { key: "memory", icon: NotebookPen, label: t("nav.memory") },
    { key: "connect", icon: Blocks, label: t("nav.connect") },
    { key: "diagnostics", icon: Activity, label: t("nav.diagnostics") },
    { key: "settings", icon: SlidersHorizontal, label: t("nav.settings") },
  ];

  const state = status?.session?.state ?? "ready";
  const stateTone =
    state === "running" || state === "listening"
      ? "green"
      : state === "reviewing"
      ? "amber"
      : state === "paused"
      ? "blue"
      : "muted";
  const mode = status?.settings?.mode ?? "standard";
  const paused = state === "paused";

  return (
    <aside
      className={`flex shrink-0 flex-col border-r transition-all duration-200 ${
        collapsed ? "w-16" : "w-56"
      }`}
      style={{
        background: "var(--bg-sidebar)",
        borderColor: "var(--border)",
      }}
    >
      <div className="flex-1 overflow-y-auto px-2.5 pt-3">
        <nav className="space-y-1">
          {nav.map((item) => {
            const Icon = item.icon;
            const active = page === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setPage(item.key)}
                title={collapsed ? item.label : undefined}
                className={`group relative flex w-full items-center rounded-xl text-[13px] font-medium transition-all duration-150 ${
                  collapsed ? "justify-center px-0 py-2.5" : "gap-3 px-3 py-2.5"
                } ${active ? "" : "muted hover:text-[var(--text)] hover:bg-[var(--bg-elevated)]"}`}
                style={
                  active
                    ? { background: "var(--accent-soft)", color: "var(--accent)" }
                    : undefined
                }
              >
                {active && !collapsed && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full"
                    style={{ background: "var(--accent)" }}
                  />
                )}
                <Icon size={17} strokeWidth={active ? 2.2 : 1.8} className="shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
                {!collapsed && item.key === "connect" && (status?.active_jobs ?? 0) > 0 && (
                  <span className="ml-auto badge bg-brand-soft px-1.5">
                    {status?.active_jobs}
                  </span>
                )}
                {!collapsed && item.key === "console" && (state === "running" || state === "reviewing") && (
                  <span
                    className={`ml-auto h-2 w-2 rounded-full animate-pulse-dot ${
                      state === "reviewing" ? "bg-amber-400" : "bg-emerald-400"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {!collapsed ? (
        <div className="p-2.5">
          <div
            className="rounded-xl border p-3"
            style={{
              background: "var(--bg-card)",
              borderColor: "var(--border)",
            }}
          >
            <div className="flex items-center justify-between">
              <ToneBadge tone={connected ? stateTone : "muted"} dot>
                {connected ? stateLabel(state, locale) : locale === "zh-CN" ? "未连接" : "Offline"}
              </ToneBadge>
              {connected && (
                <span className="mono text-[10px] subtle">
                  #{status?.session?.session_id?.slice(0, 6)}
                </span>
              )}
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] muted">
              <span>{locale === "zh-CN" ? "执行模式" : "Mode"}</span>
              <span className="font-medium text-[var(--text)]">{modeLabel(mode, locale)}</span>
            </div>
            {connected && (
              <div className="mt-2.5 flex items-center gap-1.5">
                {state === "running" || state === "listening" ? (
                  <button
                    className="btn-secondary btn-sm flex-1"
                    onClick={() => runControl("pause")}
                    title={locale === "zh-CN" ? "暂停自动操作" : "Pause"}
                  >
                    <Pause size={12} />
                    {locale === "zh-CN" ? "暂停" : "Pause"}
                  </button>
                ) : paused ? (
                  <button
                    className="btn-primary btn-sm flex-1"
                    onClick={() => runControl("resume")}
                    title={locale === "zh-CN" ? "恢复会话" : "Resume"}
                  >
                    <Play size={12} />
                    {locale === "zh-CN" ? "恢复" : "Resume"}
                  </button>
                ) : null}
                <button
                  className="btn-danger btn-sm flex-1"
                  onClick={() => runControl("stop")}
                  title={locale === "zh-CN" ? "立即停止当前任务" : "Stop now"}
                >
                  <Square size={11} fill="currentColor" />
                  {locale === "zh-CN" ? "急停" : "Stop"}
                </button>
                <button
                  className="btn-ghost btn-sm px-2"
                  onClick={() => runControl("reset")}
                  title={locale === "zh-CN" ? "重置会话上下文" : "Reset session"}
                >
                  <RotateCcw size={13} />
                </button>
              </div>
            )}
          </div>

          <div className="mt-2.5 flex items-center gap-1.5 px-1 text-[10.5px] subtle leading-relaxed">
            <ShieldCheck size={13} className="shrink-0 text-green-c" />
            <span>
              {locale === "zh-CN"
                ? "移动鼠标即接管 · 双击 Esc 急停"
                : "Move mouse to take over · Double-Esc stops"}
            </span>
          </div>
        </div>
      ) : (
        <div className="p-2.5 flex justify-center">
          <ShieldCheck size={17} className="text-green-c" />
        </div>
      )}

      <div className="border-t p-2 flex justify-center" style={{ borderColor: "var(--border)" }}>
        <button
          className="btn-ghost btn-sm w-full"
          onClick={() => setCollapsed((v) => !v)}
          title={collapsed ? t("nav.expand") : t("nav.collapse")}
        >
          {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          {!collapsed && <span>{t("nav.collapse")}</span>}
        </button>
      </div>
    </aside>
  );
}
