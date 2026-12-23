import { invoke } from "@tauri-apps/api/core";
import type {
  ConfigBundle,
  ConnectHostStatus,
  DaemonStatus,
  MemoryInfo,
  ProbeResult,
  ScreenPreview,
  SystemInfo,
  UsageResponse,
  ProviderConfig,
} from "./types";

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export async function call<T = any>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  try {
    return (await invoke(cmd, args)) as T;
  } catch (err: any) {
    if (err && typeof err === "object" && "message" in err) {
      throw new ApiError(String(err.code ?? "error"), String(err.message));
    }
    throw new ApiError("error", String(err ?? "未知错误"));
  }
}

export const api = {
  systemInfo: () => call<SystemInfo>("get_system_info"),
  status: () => call<DaemonStatus>("get_status"),
  daemonStart: () => call("daemon_start"),
  daemonStop: () => call("daemon_stop"),
  daemonRestart: () => call("daemon_restart"),
  daemonLogs: () => call<string[]>("daemon_logs"),

  sendPrompt: (text: string) => call<any>("send_prompt", { text }),
  getSessionEvents: (afterSeq: number, limit = 200) =>
    call<any>("get_session_events", { afterSeq, limit }),
  sessionControl: (action: "pause" | "resume" | "stop" | "reset") =>
    call("session_control", { action }),
  updateRuntimeSettings: (patch: Record<string, unknown>) =>
    call("update_runtime_settings", { patch }),
  setModeLocal: (mode: string) => call("set_mode_local", { mode }),

  observeScreen: (monitorId: string | null = null, maxEdge: number | null = 1280) =>
    call<ScreenPreview>("observe_screen", { monitorId, maxEdge }),

  getConfig: () => call<ConfigBundle>("get_config"),
  saveConfigRaw: (rawToml: string) => call<ConfigBundle>("save_config_raw", { rawToml }),
  updateConfigValues: (updates: Record<string, unknown>) =>
    call<ConfigBundle>("update_config_values", { updates }),

  saveProvider: (
    name: string,
    provider: ProviderConfig,
    originalName?: string | null,
    apiKey?: string | null,
    clearApiKey?: boolean
  ) =>
    call("save_provider", {
      name,
      originalName: originalName ?? null,
      provider,
      apiKey: apiKey ?? null,
      clearApiKey: clearApiKey ?? false,
    }),
  setProviderApiKey: (name: string, apiKey: string) =>
    call("set_provider_api_key", { name, apiKey }),
  clearProviderApiKey: (name: string) =>
    call("clear_provider_api_key", { name }),
  removeProvider: (name: string) => call("remove_provider", { name }),
  bindRole: (role: string, provider: string, model?: string | null) =>
    call("bind_role", { role, provider, model: model || null }),
  testProvider: (name: string, role?: string | null) =>
    call<ProbeResult>("test_provider", { name, role: role ?? null }),

  listCredentials: () => call<string[]>("list_credentials"),
  setCredential: (name: string, value: string) =>
    call("set_credential", { name, value }),
  removeCredential: (name: string) => call("remove_credential", { name }),

  getUsage: (days: number) => call<UsageResponse>("get_usage", { days }),
  getHistory: (days: number) => call<any[]>("get_history", { days }),
  replayHistory: (sessionId: string, timestampMs?: number | null) =>
    call("replay_history", {
      sessionId,
      timestampMs: timestampMs ?? null,
    }),

  memoryList: () => call<MemoryInfo>("memory_list"),
  memoryAdd: (entry: string) => call<MemoryInfo>("memory_add", { entry }),
  memoryForget: (index: number, revision: number) =>
    call<MemoryInfo>("memory_forget", { index, revision }),
  memoryReload: () => call<MemoryInfo>("memory_reload"),

  listConnectHosts: () => call<ConnectHostStatus[]>("list_connect_hosts"),
  setConnectHost: (host: string, connectFlag: boolean) =>
    call("set_connect_host", { host, connectFlag }),

  uplinkList: () => call("uplink_list"),
  uplinkAction: (
    action: string,
    opts: { name?: string; text?: string; jobRef?: string } = {}
  ) =>
    call("uplink_action", {
      action,
      name: opts.name ?? null,
      text: opts.text ?? null,
      jobRef: opts.jobRef ?? null,
    }),

  runSelfCheck: () => call("run_self_check"),
  runDoctor: (auth: boolean, allRoutes: boolean) =>
    call("run_doctor", { auth, allRoutes }),
  openPath: (path: string) => call("open_path", { path }),
  recordControl: (action: "start" | "stop" | "status") =>
    call("record_control", { action }),
  listSkins: () => call<string[]>("list_skins"),
};

export function fmtDurationMs(ms?: number | null): string {
  if (ms == null || Number.isNaN(ms)) return "-";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function fmtNum(n?: number | null): string {
  if (n == null) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toLocaleString();
}

export function fmtUsd(microUsd?: number | null): string {
  if (!microUsd) return "$0.00";
  const usd = microUsd / 1_000_000;
  if (usd < 0.01) return `$${usd.toFixed(5)}`;
  if (usd < 1) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(2)}`;
}

export function fmtTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function fmtDateTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")} ${fmtTime(ts)}`;
}
