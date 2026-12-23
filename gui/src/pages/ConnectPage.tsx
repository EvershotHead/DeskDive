import React, { useCallback, useEffect, useState } from "react";
import {
  Blocks,
  CheckCircle2,
  FolderOpen,
  Loader2,
  Plug,
  PlugZap,
  RefreshCw,
  Send,
  Square,
  Terminal,
} from "lucide-react";
import { api } from "../api";
import { friendlyError, useI18n } from "../i18n";
import { useApp } from "../context/AppContext";
import {
  CopyButton,
  PageHeader,
  Select,
  ToneBadge,
  useToast,
} from "../components/Primitives";
import type { ConnectHostStatus } from "../types";

const HOST_COLORS: Record<string, string> = {
  "claude-code": "#D97757",
  codex: "#10A37F",
  cursor: "#3B82F6",
  opencode: "#8B5CF6",
  antigravity: "#4285F4",
  "github-copilot": "#1F6FEB",
};

export default function ConnectPage() {
  const { connected, configBundle, sysInfo } = useApp();
  const { t, locale } = useI18n();
  const toast = useToast();

  const [hosts, setHosts] = useState<ConnectHostStatus[]>([]);
  const [busyHost, setBusyHost] = useState<string | null>(null);
  const [snippetTab, setSnippetTab] = useState<"standard" | "opencode" | "codex">("standard");

  const [uplinks, setUplinks] = useState<any[]>([]);
  const [uplinkPrompt, setUplinkPrompt] = useState<Record<string, string>>({});
  const [jobRefs, setJobRefs] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<Record<string, string[]>>({});
  const [steerText, setSteerText] = useState<Record<string, string>>({});
  const [uplinkBusy, setUplinkBusy] = useState<string | null>(null);

  const loadHosts = useCallback(async () => {
    try {
      const list = await api.listConnectHosts();
      setHosts(list);
    } catch (e) {
      toast.error(friendlyError(e, locale));
    }
  }, [toast, locale]);

  const loadUplinks = useCallback(async () => {
    if (!connected) {
      setUplinks([]);
      return;
    }
    try {
      const res: any = await api.uplinkList();
      const arr = Array.isArray(res) ? res : res?.uplinks;
      if (Array.isArray(arr)) setUplinks(arr);
    } catch {
      // Quietly ignore transient poll errors.
    }
  }, [connected]);

  useEffect(() => {
    loadHosts();
  }, [loadHosts]);

  useEffect(() => {
    loadUplinks();
    const id = window.setInterval(loadUplinks, 3000);
    return () => window.clearInterval(id);
  }, [loadUplinks]);

  const toggleHost = async (h: ConnectHostStatus) => {
    setBusyHost(h.host);
    try {
      await api.setConnectHost(h.host, !h.registered);
      toast.success(
        !h.registered
          ? (locale === "zh-CN"
              ? `已接入 ${h.name}，请重启 ${h.name} 客户端使其加载新的 MCP 服务。`
              : `Connected ${h.name}. Restart the client.`)
          : locale === "zh-CN"
          ? `已从 ${h.name} 配置中移除 DeskDive。`
          : `Disconnected ${h.name}.`
      );
      await loadHosts();
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setBusyHost(null);
    }
  };

  const exePath = sysInfo?.daemonBin ?? "deskdive";
  const snippets: Record<typeof snippetTab, string> = {
    standard: JSON.stringify(
      {
        mcpServers: {
          deskdive: { command: exePath, args: ["mcp"] },
        },
      },
      null,
      2
    ),
    opencode: JSON.stringify(
      {
        mcp: {
          deskdive: { type: "local", command: [exePath, "mcp"] },
        },
      },
      null,
      2
    ),
    codex: `[mcp_servers.deskdive]\ncommand = '${exePath}'\nargs = ["mcp"]\n`,
  };

  const sendToUplink = async (name: string) => {
    const text = (uplinkPrompt[name] ?? "").trim();
    if (!text) return;
    setUplinkBusy(name);
    try {
      const res: any = await api.uplinkAction("prompt", { name, text });
      const jr = findUuid(res);
      if (jr) setJobRefs((prev) => ({ ...prev, [name]: jr }));
      setUplinkPrompt((prev) => ({ ...prev, [name]: "" }));
      toast.success(locale === "zh-CN" ? `已向 ${name} 下发任务` : "Prompt sent");
      await loadUplinks();
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setUplinkBusy(null);
    }
  };

  const pollProgress = async (name: string, jobRef: string) => {
    try {
      const res: any = await api.uplinkAction("progress", { jobRef });
      const page = res?.uplink_progress ?? res;
      const entries = page?.entries;
      if (Array.isArray(entries)) {
        setProgress((prev) => ({
          ...prev,
          [name]: entries.map((e: any) => `#${e.seq} ${e.message}`),
        }));
      }
    } catch (e) {
      toast.error(friendlyError(e, locale));
    }
  };

  const cancelJob = async (jobRef: string) => {
    try {
      await api.uplinkAction("cancel", { jobRef });
      toast.success(locale === "zh-CN" ? "已发送取消指令" : "Cancel sent");
      await loadUplinks();
    } catch (e) {
      toast.error(friendlyError(e, locale));
    }
  };

  const steerJob = async (name: string, jobRef: string) => {
    const text = (steerText[name] ?? "").trim();
    if (!text) return;
    try {
      await api.uplinkAction("steer", { jobRef, text });
      setSteerText((prev) => ({ ...prev, [name]: "" }));
      toast.success(locale === "zh-CN" ? "追加指令已投递" : "Steered");
    } catch (e) {
      toast.error(friendlyError(e, locale));
    }
  };

  return (
    <div className="p-6">
      <PageHeader
        title={t("nav.connect")}
        subtitle={
          locale === "zh-CN"
            ? "把 DeskDive 作为 MCP 工具服务器接入你的编程助手，或通过本地 Uplink 驱动 ACP 智能体"
            : "Connect DeskDive to coding agents via MCP or local ACP uplinks"
        }
        actions={
          <button className="btn-secondary" onClick={loadHosts}>
            <RefreshCw size={14} />
            {t("common.refresh")}
          </button>
        }
      />

      <div className="card mb-5 p-4 border-l-4" style={{ borderLeftColor: "var(--accent)" }}>
        <div className="flex items-start gap-3">
          <Blocks size={20} className="mt-0.5 shrink-0 text-brand-c" />
          <div>
            <div className="text-[13.5px] font-semibold">
              {locale === "zh-CN" ? "让编程助手获得「眼睛和手」" : "Give your coding agent eyes and hands"}
            </div>
            <p className="mt-1 text-xs muted leading-relaxed">
              {locale === "zh-CN"
                ? "接入后，编程助手会通过 stdio MCP 调用 DeskDive 的 6 个桌面工具。DeskDive 只修改对方配置文件中的 deskdive 条目，绝不触碰你已有的模型提供商或 API Key 配置；MCP 客户端同样无法代点本地高危确认卡片。"
                : "Only DeskDive's own MCP entry is written; your model providers and keys remain untouched."}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {[
                ["desktop_observe", "观察屏幕"],
                ["desktop_act", "执行操作"],
                ["overlay_annotate", "悬浮标注"],
                ["session_status", "会话状态"],
                ["session_resume", "恢复会话"],
                ["session_stop", "停止会话"],
              ].map(([code, zh]) => (
                <span key={code} className="badge bg-[var(--bg-input)] muted border" style={{ borderColor: "var(--border)" }}>
                  <span className="mono text-[10.5px]">{code}</span>
                  <span className="ml-1 text-[10.5px]">{zh}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 mb-6">
        {hosts.map((h) => (
          <div key={h.host} className="card flex flex-col p-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-white text-sm font-bold shadow-sm"
                  style={{ background: HOST_COLORS[h.host] ?? "#EE5A36" }}
                >
                  {h.name.slice(0, 2)}
                </div>
                <div>
                  <div className="text-[14px] font-semibold">{h.name}</div>
                  <ToneBadge tone={h.registered ? "green" : "muted"} dot className="mt-1">
                    {h.registered
                      ? locale === "zh-CN" ? "已接入 MCP" : "Connected"
                      : locale === "zh-CN" ? "未接入" : "Not connected"}
                  </ToneBadge>
                </div>
              </div>
            </div>
            <p className="mt-3 text-xs muted leading-relaxed min-h-[32px]">{h.description}</p>
            <div
              className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-input)] px-2.5 py-2 border"
              style={{ borderColor: "var(--border)" }}
            >
              <span className="mono text-[10px] subtle truncate" title={h.configPath}>
                {h.configPath}
              </span>
              <button
                className="subtle hover:text-[var(--text)] shrink-0"
                title={t("common.openFolder")}
                onClick={() => api.openPath(h.configPath).catch(() => {})}
              >
                <FolderOpen size={13} />
              </button>
            </div>
            <div className="mt-auto pt-3.5 flex items-center justify-between">
              {h.registered ? (
                <button
                  className="btn-secondary w-full"
                  disabled={busyHost === h.host}
                  onClick={() => toggleHost(h)}
                >
                  {busyHost === h.host ? <Loader2 size={14} className="animate-spin" /> : <PlugZap size={14} className="text-red-c" />}
                  {locale === "zh-CN" ? "断开接入" : "Disconnect"}
                </button>
              ) : (
                <button
                  className="btn-primary w-full"
                  disabled={busyHost === h.host}
                  onClick={() => toggleHost(h)}
                >
                  {busyHost === h.host ? <Loader2 size={14} className="animate-spin" /> : <Plug size={14} />}
                  {locale === "zh-CN" ? "一键接入" : "Connect"}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Manual config */}
      <div className="card p-5 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="section-title">
            <Terminal size={15} className="text-brand-c" />
            {locale === "zh-CN" ? "手动配置 MCP（适用于其他支持 MCP 的客户端）" : "Manual MCP configuration"}
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={snippetTab}
              onChange={(v) => setSnippetTab(v as any)}
              options={[
                { value: "standard", label: "Claude / Cursor JSON" },
                { value: "opencode", label: "OpenCode JSON" },
                { value: "codex", label: "Codex TOML" },
              ]}
            />
            <CopyButton text={snippets[snippetTab]} label={t("common.copy")} />
          </div>
        </div>
        <pre className="overflow-x-auto rounded-xl bg-[var(--bg-input)] p-4 mono text-xs border select-text" style={{ borderColor: "var(--border)" }}>
          {snippets[snippetTab]}
        </pre>
      </div>

      {/* Local Uplinks */}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[14px] font-semibold">
          {locale === "zh-CN" ? "本地 Agent 任务（Uplink）" : "Local Agent Uplinks"}
        </h2>
        <span className="text-xs muted">{uplinks.length} {locale === "zh-CN" ? "个已加载" : "loaded"}</span>
      </div>

      {!connected ? (
        <div className="card p-6 text-center text-xs muted">
          {locale === "zh-CN"
            ? "启动守护进程后，此处会显示配置文件中已启用的本地 ACP 智能体（如 codex-acp、claude-agent-acp、qwen）并可向其下发任务。"
            : "Start the daemon to manage local ACP uplinks."}
        </div>
      ) : uplinks.length === 0 ? (
        <div className="card p-6 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs muted leading-relaxed">
            <div className="font-semibold text-[var(--text)] mb-1">
              {locale === "zh-CN" ? "当前未启用本地 Uplink 智能体" : "No local uplinks enabled"}
            </div>
            {locale === "zh-CN"
              ? "你可以在配置文件的 [uplinks.<名称>] 段中启用本机安装的 ACP 智能体（例如 qwen、gemini、codex-acp），让它们在 DeskDive 的本地安全门控下协同工作。"
              : "Configure [uplinks.<name>] sections in deskdive.toml to enable local ACP agents."}
          </div>
          {configBundle?.path && (
            <button className="btn-secondary btn-sm" onClick={() => api.openPath(configBundle.path)}>
              <FolderOpen size={13} />
              {locale === "zh-CN" ? "打开配置文件" : "Open config"}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {uplinks.map((u: any) => {
            const jobId = jobRefs[u.name] ?? extractJobRef(u.active_job);
            return (
              <div key={u.name} className="card p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{u.name}</span>
                    <span className="badge bg-[var(--bg-elevated)] muted mono text-[10px]">{u.kind}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {u.permission_pending && <ToneBadge tone="amber">等待权限批准</ToneBadge>}
                    {u.active_job && <ToneBadge tone="blue" dot>{locale === "zh-CN" ? "任务进行中" : "Active"}</ToneBadge>}
                  </div>
                </div>

                <div className="mt-3 flex gap-2">
                  <input
                    className="input"
                    value={uplinkPrompt[u.name] ?? ""}
                    onChange={(e) => setUplinkPrompt((p) => ({ ...p, [u.name]: e.target.value }))}
                    placeholder={locale === "zh-CN" ? "给该本地 Agent 下达任务…" : "Prompt this agent…"}
                  />
                  <button
                    className="btn-primary shrink-0"
                    disabled={uplinkBusy === u.name}
                    onClick={() => sendToUplink(u.name)}
                  >
                    <Send size={13} />
                    {locale === "zh-CN" ? "下发" : "Send"}
                  </button>
                </div>

                {jobId && (
                  <div className="mt-3 rounded-xl border p-3" style={{ borderColor: "var(--border)", background: "var(--bg-input)" }}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="mono text-[10px] subtle">Job: {jobId.slice(0, 8)}…</span>
                      <div className="flex items-center gap-1.5">
                        <button className="btn-ghost btn-sm h-7 px-2 text-xs" onClick={() => pollProgress(u.name, jobId)}>
                          <RefreshCw size={12} />
                          {locale === "zh-CN" ? "拉取进度" : "Progress"}
                        </button>
                        <button className="btn-danger btn-sm h-7 px-2 text-xs" onClick={() => cancelJob(jobId)}>
                          <Square size={10} fill="currentColor" />
                          {locale === "zh-CN" ? "取消" : "Cancel"}
                        </button>
                      </div>
                    </div>
                    {progress[u.name]?.length ? (
                      <div className="max-h-36 overflow-y-auto mono text-[11px] space-y-1 muted mb-2 select-text">
                        {progress[u.name].map((line, i) => (
                          <div key={i}>{line}</div>
                        ))}
                      </div>
                    ) : null}
                    <div className="flex gap-2">
                      <input
                        className="input h-8 text-xs"
                        value={steerText[u.name] ?? ""}
                        onChange={(e) => setSteerText((p) => ({ ...p, [u.name]: e.target.value }))}
                        placeholder={locale === "zh-CN" ? "向正在运行的任务追加/修正指令 (Steer)…" : "Steer running job…"}
                      />
                      <button className="btn-secondary btn-sm" onClick={() => steerJob(u.name, jobId)}>
                        Steer
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function findUuid(v: any): string | null {
  if (!v) return null;
  if (typeof v === "string" && v.length >= 32) return v;
  if (Array.isArray(v) && v.length > 0) return findUuid(v[0]);
  if (typeof v === "object") {
    for (const key of ["job_ref", "prompted", "id", "jobRef"]) {
      if (key in v) {
        const r = findUuid(v[key]);
        if (r) return r;
      }
    }
  }
  return null;
}

function extractJobRef(v: any): string | null {
  return findUuid(v);
}
