import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Languages,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Play,
  Power,
  RotateCw,
  Sun,
  X,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n";
import { LogoMark } from "./Primitives";

export default function Titlebar() {
  const { connected, daemonBusy, startDaemon, stopDaemon, restartDaemon, theme, setTheme, changeLocale } =
    useApp();
  const { t, locale } = useI18n();
  const [maximized, setMaximized] = useState(false);
  const win = getCurrentWindow();

  useEffect(() => {
    win.isMaximized().then(setMaximized).catch(() => {});
    const unlisten = win.onResized(() => {
      win.isMaximized().then(setMaximized).catch(() => {});
    });
    return () => {
      unlisten.then((fn) => fn()).catch(() => {});
    };
  }, [win]);

  return (
    <div
      className="relative z-30 flex h-11 shrink-0 items-center border-b select-none"
      style={{
        background: "var(--bg-sidebar)",
        borderColor: "var(--border)",
      }}
      data-tauri-drag-region
    >
      <div
        className="flex items-center gap-2.5 pl-3.5 pr-3"
        data-tauri-drag-region
      >
        <div data-tauri-drag-region>
          <LogoMark size={24} />
        </div>
        <div className="flex items-center gap-2" data-tauri-drag-region>
          <span className="text-[14px] font-bold tracking-tight" data-tauri-drag-region>
            DeskDive
          </span>
          <span
            className="badge bg-brand-soft text-[10px] px-1.5 py-0"
            data-tauri-drag-region
          >
            {t("app.tagline")}
          </span>
          <span className="mono text-[10px] subtle" data-tauri-drag-region>
            v0.4.2
          </span>
        </div>
      </div>

      <div className="flex-1 h-full" data-tauri-drag-region />

      <div className="flex items-center gap-1.5 pr-2">
        <div
          className={`mr-1 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
            connected ? "bg-green-soft" : "bg-[var(--bg-elevated)] muted"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              connected ? "bg-emerald-400 animate-pulse-dot" : "bg-gray-400"
            }`}
          />
          <span>{connected ? t("daemon.online") : t("daemon.offline")}</span>
          {daemonBusy && <Loader2 size={11} className="animate-spin" />}
        </div>

        {!connected ? (
          <button
            className="btn-primary btn-sm mr-1"
            disabled={daemonBusy !== null}
            onClick={() => {
              startDaemon().catch(() => {});
            }}
          >
            {daemonBusy === "start" ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Play size={12} fill="currentColor" />
            )}
            {daemonBusy === "start" ? t("daemon.starting") : t("daemon.start")}
          </button>
        ) : (
          <>
            <button
              className="btn-ghost h-8 w-8 p-0 rounded-lg"
              title={t("daemon.restart")}
              disabled={daemonBusy !== null}
              onClick={() => {
                restartDaemon().catch(() => {});
              }}
            >
              <RotateCw size={14} className={daemonBusy === "restart" ? "animate-spin" : ""} />
            </button>
            <button
              className="btn-ghost h-8 w-8 p-0 rounded-lg hover:text-red-c"
              title={t("daemon.stop")}
              disabled={daemonBusy !== null}
              onClick={() => {
                stopDaemon().catch(() => {});
              }}
            >
              <Power size={14} />
            </button>
          </>
        )}

        <div className="mx-1 h-4 w-px bg-[var(--border-strong)]" />

        <button
          className="btn-ghost h-8 px-2 rounded-lg text-xs font-medium"
          title={locale === "zh-CN" ? "Switch to English" : "切换到简体中文"}
          onClick={() => {
            changeLocale(locale === "zh-CN" ? "en" : "zh-CN").catch(() => {});
          }}
        >
          <Languages size={14} />
          <span>{locale === "zh-CN" ? "中" : "EN"}</span>
        </button>

        <button
          className="btn-ghost h-8 w-8 p-0 rounded-lg"
          title={theme === "dark" ? (locale === "zh-CN" ? "切换到浅色模式" : "Switch to light theme") : "切换到深色模式"}
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        >
          {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        <div className="mx-1 h-4 w-px bg-[var(--border-strong)]" />

        <div className="flex items-center -mr-2">
          <button
            className="flex h-11 w-11 items-center justify-center muted transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text)]"
            onClick={() => win.minimize()}
            title="最小化"
          >
            <Minus size={15} />
          </button>
          <button
            className="flex h-11 w-11 items-center justify-center muted transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text)]"
            onClick={() => win.toggleMaximize()}
            title={maximized ? "还原" : "最大化"}
          >
            {maximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
          <button
            className="flex h-11 w-11 items-center justify-center muted transition hover:bg-[#E81123] hover:text-white"
            onClick={() => win.close()}
            title="关闭窗口（守护进程保持后台运行）"
          >
            <X size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
