import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api } from "../api";
import { friendlyError, modeLabel, pauseCauseText, useI18n } from "../i18n";
import { ConfirmDialog, useToast } from "../components/Primitives";
import type {
  ConfigBundle,
  DaemonStatus,
  ExecutionModeTag,
  LocaleCode,
  SessionEventPage,
  SystemInfo,
} from "../types";

export type PageKey =
  | "console"
  | "models"
  | "activity"
  | "memory"
  | "connect"
  | "diagnostics"
  | "settings";

export type ChatItem =
  | { id: string; type: "user"; text: string; ts: number }
  | {
      id: string;
      type: "assistant";
      text: string;
      ts: number;
      streaming: boolean;
      outcome?: string;
      endedAt?: number;
      error?: string;
      external?: boolean;
    }
  | {
      id: string;
      type: "notice";
      tone: "info" | "warn" | "error" | "success";
      text: string;
      ts: number;
    };

const MODE_RANK: Record<string, number> = {
  standard: 0,
  step_confirm: 1,
  dry_run: 2,
  guide: 3,
};

interface AppContextValue {
  sysInfo: SystemInfo | null;
  configBundle: ConfigBundle | null;
  refreshConfig: () => Promise<ConfigBundle | null>;
  setConfigBundle: (b: ConfigBundle) => void;

  status: DaemonStatus | null;
  statusRef: React.MutableRefObject<DaemonStatus | null>;
  connected: boolean;
  daemonBusy: null | "start" | "stop" | "restart";
  startDaemon: () => Promise<void>;
  stopDaemon: () => Promise<void>;
  restartDaemon: () => Promise<void>;

  applyPatch: (
    patch: Record<string, unknown>,
    tomlMap?: Record<string, unknown>,
    silent?: boolean
  ) => Promise<"live" | "config" | "prompted">;
  changeMode: (mode: ExecutionModeTag) => Promise<void>;
  runControl: (action: "pause" | "resume" | "stop" | "reset") => Promise<void>;

  theme: "dark" | "light";
  setTheme: (t: "dark" | "light") => void;
  changeLocale: (l: LocaleCode) => Promise<void>;

  page: PageKey;
  setPage: (p: PageKey) => void;

  chatItems: ChatItem[];
  sendText: (text: string) => Promise<void>;
  clearChat: () => void;
  chatSending: boolean;
  needsRestartHint: boolean;
  setNeedsRestartHint: (v: boolean) => void;
}

const AppCtx = createContext<AppContextValue | null>(null);

let uidCounter = 1;
const uid = (prefix: string) => `${prefix}-${Date.now()}-${uidCounter++}`;

export function AppProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const { locale, setLocale, t } = useI18n();
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const [sysInfo, setSysInfo] = useState<SystemInfo | null>(null);
  const [configBundle, setConfigBundle] = useState<ConfigBundle | null>(null);
  const [status, setStatus] = useState<DaemonStatus | null>(null);
  const statusRef = useRef<DaemonStatus | null>(null);
  statusRef.current = status;
  const [connected, setConnected] = useState(false);
  const connectedRef = useRef(false);
  connectedRef.current = connected;
  const [daemonBusy, setDaemonBusy] = useState<null | "start" | "stop" | "restart">(null);

  const [theme, setThemeState] = useState<"dark" | "light">(() => {
    const saved = localStorage.getItem("deskdive.gui.theme");
    return saved === "light" ? "light" : "dark";
  });
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("deskdive.gui.theme", theme);
  }, [theme]);
  const setTheme = useCallback((t: "dark" | "light") => setThemeState(t), []);

  const [page, setPage] = useState<PageKey>("console");
  const [needsRestartHint, setNeedsRestartHint] = useState(false);

  // ---------------- Chat state & refs ----------------
  const [chatItems, setChatItems] = useState<ChatItem[]>([]);
  const [chatSending, setChatSending] = useState(false);
  const cursorRef = useRef(0);
  const openBubbleIdRef = useRef<string | null>(null);
  const activeTurnRef = useRef<{
    startedAt: number;
    lastDeltaAt: number;
    outcome?: string;
  } | null>(null);
  const journalSupportedRef = useRef(true);
  const prevStateTagRef = useRef<string | null>(null);
  const lastNoticeRef = useRef<{ text: string; ts: number } | null>(null);

  const pushNotice = useCallback(
    (tone: "info" | "warn" | "error" | "success", text: string) => {
      const now = Date.now();
      if (
        lastNoticeRef.current &&
        lastNoticeRef.current.text === text &&
        now - lastNoticeRef.current.ts < 8000
      ) {
        return;
      }
      lastNoticeRef.current = { text, ts: now };
      setChatItems((prev) => [
        ...prev,
        { id: uid("notice"), type: "notice", tone, text, ts: now },
      ]);
    },
    []
  );

  const ensureOpenBubble = useCallback((external: boolean) => {
    if (openBubbleIdRef.current) {
      const id = openBubbleIdRef.current;
      setChatItems((prev) =>
        prev.map((it) =>
          it.id === id && it.type === "assistant" ? { ...it, streaming: true } : it
        )
      );
      return id;
    }
    const id = uid("asst");
    openBubbleIdRef.current = id;
    activeTurnRef.current = { startedAt: Date.now(), lastDeltaAt: Date.now() };
    setChatItems((prev) => [
      ...prev,
      {
        id,
        type: "assistant",
        text: "",
        ts: Date.now(),
        streaming: true,
        external,
      },
    ]);
    return id;
  }, []);

  const closeBubble = useCallback((outcome?: string) => {
    const id = openBubbleIdRef.current;
    if (!id) return;
    const ended = Date.now();
    setChatItems((prev) =>
      prev.map((it) =>
        it.id === id && it.type === "assistant"
          ? {
              ...it,
              streaming: false,
              endedAt: it.endedAt ?? ended,
              outcome: outcome ?? it.outcome,
            }
          : it
      )
    );
    openBubbleIdRef.current = null;
    activeTurnRef.current = null;
  }, []);

  // ---------------- Config & system info ----------------
  const refreshConfig = useCallback(async () => {
    try {
      const b = await api.getConfig();
      setConfigBundle(b);
      return b;
    } catch (e: any) {
      toast.error(friendlyError(e, localeRef.current));
      return null;
    }
  }, [toast]);

  useEffect(() => {
    api
      .systemInfo()
      .then(setSysInfo)
      .catch((e) => toast.error(friendlyError(e, localeRef.current)));
    refreshConfig();
  }, [refreshConfig, setLocale, toast]);

  // ---------------- Status polling ----------------
  const refreshStatusOnce = useCallback(async () => {
    try {
      const s = await api.status();
      setStatus(s);
      setConnected(true);
      return s;
    } catch {
      setConnected(false);
      return null;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const s = await api.status();
        if (!alive) return;
        setStatus(s);
        setConnected(true);
      } catch {
        if (!alive) return;
        setConnected(false);
      }
    };
    tick();
    const id = window.setInterval(tick, 1100);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  // ---------------- Session event journal polling ----------------
  useEffect(() => {
    let alive = true;
    let busy = false;
    const tick = async () => {
      if (!alive || busy || !connectedRef.current) return;
      busy = true;
      try {
        const pageData = (await api.getSessionEvents(cursorRef.current, 200)) as SessionEventPage;
        if (!alive) return;
        if (pageData && typeof pageData.next_cursor === "number") {
          cursorRef.current = pageData.next_cursor;
        }
        const entries = Array.isArray(pageData?.entries) ? pageData.entries : [];
        for (const entry of entries) {
          if (entry.kind === "text") {
            const id = openBubbleIdRef.current ?? ensureOpenBubble(true);
            if (activeTurnRef.current) {
              activeTurnRef.current.lastDeltaAt = Date.now();
            }
            setChatItems((prev) =>
              prev.map((it) =>
                it.id === id && it.type === "assistant"
                  ? { ...it, text: it.text + entry.text, streaming: true }
                  : it
              )
            );
          } else if (entry.kind === "error") {
            if (openBubbleIdRef.current) {
              const id = openBubbleIdRef.current;
              setChatItems((prev) =>
                prev.map((it) =>
                  it.id === id && it.type === "assistant"
                    ? { ...it, error: it.error ? `${it.error}\n${entry.text}` : entry.text }
                    : it
                )
              );
            } else {
              pushNotice("error", entry.text);
            }
          } else if (entry.kind === "state") {
            const st = entry.text;
            if (st === prevStateTagRef.current) continue;
            prevStateTagRef.current = st;
            if (st === "running" || st === "listening" || st === "editing") {
              ensureOpenBubble(!chatSendingRef.current);
            } else if (st === "reviewing") {
              pushNotice(
                "warn",
                localeRef.current === "zh-CN"
                  ? "高危操作等待本地确认：请点击屏幕悬浮卡片上的「确认执行」或「取消」。"
                  : "High-risk action awaiting local confirmation on the HUD card."
              );
            } else if (st === "paused") {
              const text = pauseCauseText(
                statusRef.current?.session?.pause_cause,
                localeRef.current
              );
              pushNotice("warn", text);
            } else if (st === "ready" || st === "terminated") {
              if (openBubbleIdRef.current) {
                // Grace period so trailing text deltas or prompt response can attach outcome.
                const targetId = openBubbleIdRef.current;
                window.setTimeout(() => {
                  if (openBubbleIdRef.current === targetId) {
                    closeBubble(
                      activeTurnRef.current?.outcome ??
                        (st === "terminated" ? "stopped" : undefined)
                    );
                  }
                }, 450);
              }
            }
          }
        }
        journalSupportedRef.current = true;
      } catch (e: any) {
        if (!connectedRef.current) return;
        const code = String(e?.code ?? "");
        const msg = String(e?.message ?? "");
        if (
          code !== "not_connected" &&
          (msg.includes("eof") ||
            msg.includes("EOF") ||
            msg.includes("whole buffer") ||
            code === "invalid_data" ||
            code === "unknown_variant")
        ) {
          journalSupportedRef.current = false;
        }
      } finally {
        busy = false;
      }
    };
    const id = window.setInterval(tick, 600);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [closeBubble, ensureOpenBubble, pushNotice]);

  const chatSendingRef = useRef(false);
  chatSendingRef.current = chatSending;

  // ---------------- Daemon lifecycle ----------------
  const startDaemon = useCallback(async () => {
    if (daemonBusy) return;
    setDaemonBusy("start");
    try {
      await api.daemonStart();
      await refreshStatusOnce();
      toast.success(t("daemon.startedOk"));
    } catch (e: any) {
      toast.error(friendlyError(e, localeRef.current));
      throw e;
    } finally {
      setDaemonBusy(null);
    }
  }, [daemonBusy, refreshStatusOnce, t, toast]);

  const stopDaemon = useCallback(async () => {
    if (daemonBusy) return;
    setDaemonBusy("stop");
    try {
      await api.daemonStop();
      setConnected(false);
      setStatus(null);
      closeBubble("stopped");
      toast.success(t("daemon.stoppedOk"));
    } catch (e: any) {
      toast.error(friendlyError(e, localeRef.current));
      throw e;
    } finally {
      setDaemonBusy(null);
    }
  }, [daemonBusy, closeBubble, t, toast]);

  const restartDaemon = useCallback(async () => {
    if (daemonBusy) return;
    setDaemonBusy("restart");
    try {
      await api.daemonRestart();
      cursorRef.current = 0;
      prevStateTagRef.current = null;
      await refreshStatusOnce();
      setNeedsRestartHint(false);
      toast.success(t("daemon.restartedOk"));
    } catch (e: any) {
      toast.error(friendlyError(e, localeRef.current));
      throw e;
    } finally {
      setDaemonBusy(null);
    }
  }, [daemonBusy, refreshStatusOnce, t, toast]);

  // ---------------- Mode change with local-confirm flow ----------------
  const [modeConfirm, setModeConfirm] = useState<ExecutionModeTag | null>(null);
  const [modeConfirmBusy, setModeConfirmBusy] = useState(false);

  const writeModeAndRestart = useCallback(
    async (mode: ExecutionModeTag) => {
      await api.setModeLocal(mode);
      await refreshConfig();
      if (connectedRef.current) {
        await restartDaemon();
      } else {
        toast.success(
          localeRef.current === "zh-CN"
            ? `执行模式已保存为「${modeLabel(mode, "zh-CN")}」，启动守护进程后生效。`
            : "Execution mode saved to config."
        );
      }
    },
    [refreshConfig, restartDaemon, toast]
  );

  const changeMode = useCallback(
    async (mode: ExecutionModeTag) => {
      const current =
        statusRef.current?.settings?.mode ?? configBundle?.config?.control?.execution_mode;
      if (current === mode) return;
      if (!connectedRef.current) {
        try {
          await api.updateConfigValues({ "control.execution_mode": mode });
          await refreshConfig();
          toast.success(
            localeRef.current === "zh-CN"
              ? `执行模式已保存为「${modeLabel(mode, "zh-CN")}」，启动守护进程后生效。`
              : "Execution mode saved."
          );
        } catch (e) {
          toast.error(friendlyError(e, localeRef.current));
        }
        return;
      }
      const relax = (MODE_RANK[mode] ?? 0) < (MODE_RANK[current ?? "standard"] ?? 0);
      if (relax) {
        setModeConfirm(mode);
        return;
      }
      try {
        await api.updateRuntimeSettings({ mode });
        await refreshStatusOnce();
        toast.success(
          localeRef.current === "zh-CN"
            ? `已切换为「${modeLabel(mode, "zh-CN")}」`
            : `Switched to ${modeLabel(mode, localeRef.current)}`
        );
      } catch (e: any) {
        if (e?.code === "local_mode_change_required") {
          setModeConfirm(mode);
        } else {
          toast.error(friendlyError(e, localeRef.current));
        }
      }
    },
    [configBundle, refreshConfig, refreshStatusOnce, toast]
  );

  // ---------------- Runtime patch with offline fallback ----------------
  const applyPatch = useCallback(
    async (
      patch: Record<string, unknown>,
      tomlMap?: Record<string, unknown>,
      silent = false
    ): Promise<"live" | "config" | "prompted"> => {
      if ("mode" in patch && typeof patch.mode === "string") {
        const rest = { ...patch };
        delete rest.mode;
        if (Object.keys(rest).length === 0) {
          await changeMode(patch.mode as ExecutionModeTag);
          return "prompted";
        }
      }
      if (connectedRef.current) {
        try {
          await api.updateRuntimeSettings(patch);
          await refreshStatusOnce();
          if (!silent) toast.success(t("common.saved"));
          return "live";
        } catch (e: any) {
          if (e?.code === "local_mode_change_required" && patch.mode) {
            setModeConfirm(patch.mode as ExecutionModeTag);
            return "prompted";
          }
          if (!tomlMap) {
            toast.error(friendlyError(e, localeRef.current));
            throw e;
          }
        }
      }
      if (!tomlMap) {
        throw { code: "not_connected", message: "守护进程未运行" };
      }
      await api.updateConfigValues(tomlMap);
      await refreshConfig();
      if (!silent) {
        toast.success(
          localeRef.current === "zh-CN"
            ? "已写入配置文件，下次启动守护进程时生效。"
            : "Saved to configuration file (applies on next daemon start)."
        );
      }
      return "config";
    },
    [changeMode, refreshConfig, refreshStatusOnce, t, toast]
  );

  // ---------------- Session control ----------------
  const runControl = useCallback(
    async (action: "pause" | "resume" | "stop" | "reset") => {
      try {
        const res: any = await api.sessionControl(action);
        await refreshStatusOnce();
        const loc = localeRef.current;
        if (action === "stop") {
          pushNotice("info", loc === "zh-CN" ? "已发送停止指令，当前任务已终止。" : "Stop sent.");
        } else if (action === "pause") {
          pushNotice("info", loc === "zh-CN" ? "已暂停自动操作。" : "Paused.");
        } else if (action === "resume") {
          pushNotice("success", loc === "zh-CN" ? "已恢复会话。" : "Resumed.");
        } else if (action === "reset") {
          if (res === "review_active" || res?.review_active !== undefined) {
            toast.warning(
              loc === "zh-CN"
                ? "当前存在待确认操作，请先完成或取消确认卡片后再重置会话。"
                : "A review is active."
            );
          } else if (res === "agent_permission_active") {
            toast.warning(loc === "zh-CN" ? "当前有待处理的权限请求，暂时无法重置。" : "Permission active.");
          } else {
            pushNotice("success", loc === "zh-CN" ? "会话上下文已重置。" : "Session reset.");
            toast.success(loc === "zh-CN" ? "会话已重置" : "Session reset");
          }
        }
      } catch (e) {
        toast.error(friendlyError(e, localeRef.current));
      }
    },
    [pushNotice, refreshStatusOnce, toast]
  );

  // ---------------- Locale switching ----------------
  const changeLocale = useCallback(
    async (l: LocaleCode) => {
      setLocale(l);
      try {
        await api.updateConfigValues({ "ui.locale": l });
        await refreshConfig();
        if (connectedRef.current) {
          await api
            .updateRuntimeSettings({ locale: l })
            .then(() => refreshStatusOnce())
            .catch(() => {});
        }
      } catch {
        // Language preference of GUI itself still applies.
      }
    },
    [refreshConfig, refreshStatusOnce, setLocale]
  );

  // ---------------- Send prompt ----------------
  const sendText = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const loc = localeRef.current;
      if (!connectedRef.current) {
        toast.warning(loc === "zh-CN" ? "守护进程尚未运行，请先点击右上角「启动守护进程」。" : "Start the daemon first.");
        return;
      }
      const userItem: ChatItem = { id: uid("user"), type: "user", text: clean, ts: Date.now() };
      const bubbleId = uid("asst");
      const assistantItem: ChatItem = {
        id: bubbleId,
        type: "assistant",
        text: "",
        ts: Date.now(),
        streaming: true,
      };
      setChatItems((prev) => [...prev, userItem, assistantItem]);
      openBubbleIdRef.current = bubbleId;
      activeTurnRef.current = { startedAt: Date.now(), lastDeltaAt: Date.now() };
      setChatSending(true);

      try {
        const res: any = await api.sendPrompt(clean);
        const outcome =
          res?.command_outcome ??
          (typeof res === "string" ? res : undefined) ??
          "completed";
        if (activeTurnRef.current) activeTurnRef.current.outcome = outcome;
        if (!journalSupportedRef.current) {
          setChatItems((prev) =>
            prev.map((it) =>
              it.id === bubbleId && it.type === "assistant"
                ? { ...it, streaming: false, endedAt: Date.now(), outcome }
                : it
            )
          );
          if (openBubbleIdRef.current === bubbleId) {
            openBubbleIdRef.current = null;
            activeTurnRef.current = null;
          }
        } else {
          // Fallback finalize in case the ready state event fired before Prompt returned.
          window.setTimeout(() => {
            const turn = activeTurnRef.current;
            if (openBubbleIdRef.current === bubbleId) {
              if (!turn || Date.now() - turn.lastDeltaAt > 1300) {
                closeBubble(outcome);
              }
            } else {
              // Bubble already closed by state event; backfill outcome if missing.
              setChatItems((prev) =>
                prev.map((it) =>
                  it.id === bubbleId && it.type === "assistant" && !it.outcome
                    ? { ...it, outcome }
                    : it
                )
              );
            }
          }, 1700);
        }
      } catch (e: any) {
        const msg = friendlyError(e, localeRef.current);
        setChatItems((prev) =>
          prev.map((it) =>
            it.id === bubbleId && it.type === "assistant"
              ? {
                  ...it,
                  streaming: false,
                  endedAt: Date.now(),
                  error: msg,
                  outcome: "failed",
                }
              : it
          )
        );
        if (openBubbleIdRef.current === bubbleId) {
          openBubbleIdRef.current = null;
          activeTurnRef.current = null;
        }
      } finally {
        setChatSending(false);
      }
    },
    [closeBubble, toast]
  );

  const clearChat = useCallback(() => {
    setChatItems([]);
    openBubbleIdRef.current = null;
    activeTurnRef.current = null;
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      sysInfo,
      configBundle,
      refreshConfig,
      setConfigBundle,
      status,
      statusRef,
      connected,
      daemonBusy,
      startDaemon,
      stopDaemon,
      restartDaemon,
      applyPatch,
      changeMode,
      runControl,
      theme,
      setTheme,
      changeLocale,
      page,
      setPage,
      chatItems,
      sendText,
      clearChat,
      chatSending,
      needsRestartHint,
      setNeedsRestartHint,
    }),
    [
      sysInfo,
      configBundle,
      refreshConfig,
      status,
      connected,
      daemonBusy,
      startDaemon,
      stopDaemon,
      restartDaemon,
      applyPatch,
      changeMode,
      runControl,
      theme,
      setTheme,
      changeLocale,
      page,
      chatItems,
      sendText,
      clearChat,
      chatSending,
      needsRestartHint,
    ]
  );

  return (
    <AppCtx.Provider value={value}>
      {children}
      <ConfirmDialog
        open={modeConfirm !== null}
        title={locale === "zh-CN" ? "确认放宽安全执行模式" : "Confirm less restrictive mode"}
        description={
          modeConfirm
            ? locale === "zh-CN"
              ? `你选择了更宽松的「${modeLabel(modeConfirm, "zh-CN")}」模式。\n\n为防止外部程序越权降低安全限制，DeskDive 要求此类变更在本地写入配置文件并重启守护进程后才会生效。\n\n是否立即写入配置并重启守护进程？`
              : `Switching to "${modeLabel(modeConfirm, "en")}" lowers safety restrictions and requires writing local config and restarting the daemon.`
            : ""
        }
        confirmText={locale === "zh-CN" ? "写入并重启守护进程" : "Save & restart"}
        loading={modeConfirmBusy}
        onClose={() => setModeConfirm(null)}
        onConfirm={async () => {
          if (!modeConfirm) return;
          setModeConfirmBusy(true);
          try {
            await writeModeAndRestart(modeConfirm);
            toast.success(
              locale === "zh-CN"
                ? `已切换为「${modeLabel(modeConfirm, "zh-CN")}」`
                : "Mode updated"
            );
            setModeConfirm(null);
          } catch (e) {
            toast.error(friendlyError(e, locale));
          } finally {
            setModeConfirmBusy(false);
          }
        }}
      />
    </AppCtx.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
