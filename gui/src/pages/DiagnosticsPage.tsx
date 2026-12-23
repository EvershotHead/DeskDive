import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  FileText,
  FolderOpen,
  KeyRound,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Terminal,
  XCircle,
} from "lucide-react";
import { api } from "../api";
import { friendlyError, useI18n } from "../i18n";
import { useApp } from "../context/AppContext";
import {
  CopyButton,
  PageHeader,
  Toggle,
  ToneBadge,
  useToast,
} from "../components/Primitives";

export default function DiagnosticsPage() {
  const { sysInfo, connected, runControl } = useApp();
  const { t, locale } = useI18n();
  const toast = useToast();

  const [selfRes, setSelfRes] = useState<any>(null);
  const [selfBusy, setSelfBusy] = useState(false);

  const [docRes, setDocRes] = useState<any>(null);
  const [docBusy, setDocBusy] = useState(false);
  const [allRoutes, setAllRoutes] = useState(false);

  const [authRes, setAuthRes] = useState<any>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [showRaw, setShowRaw] = useState<Record<string, boolean>>({});

  const [logs, setLogs] = useState<string[]>([]);
  const [logsBusy, setLogsBusy] = useState(false);
  const [autoLogs, setAutoLogs] = useState(false);

  const loadLogs = useCallback(async (quiet = false) => {
    if (!quiet) setLogsBusy(true);
    try {
      const l = await api.daemonLogs();
      setLogs(l);
    } catch {
      if (!quiet) toast.warning(locale === "zh-CN" ? "读取日志失败" : "Failed to read logs");
    } finally {
      if (!quiet) setLogsBusy(false);
    }
  }, [locale, toast]);

  useEffect(() => {
    loadLogs(true);
  }, [loadLogs]);

  useEffect(() => {
    if (!autoLogs) return;
    const id = window.setInterval(() => loadLogs(true), 3000);
    return () => window.clearInterval(id);
  }, [autoLogs, loadLogs]);

  const runSelf = async () => {
    setSelfBusy(true);
    try {
      const r = await api.runSelfCheck();
      setSelfRes(r);
      if (r.ok && r.data?.captured) {
        toast.success(locale === "zh-CN" ? "本机环境自检完成" : "Self-check completed");
      } else {
        toast.warning(locale === "zh-CN" ? "自检未全部通过，请查看下方详情。" : "Self-check reported issues.");
      }
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setSelfBusy(false);
    }
  };

  const runDoc = async () => {
    setDocBusy(true);
    try {
      const r = await api.runDoctor(false, allRoutes);
      setDocRes(r);
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setDocBusy(false);
    }
  };

  const runAuth = async () => {
    setAuthBusy(true);
    try {
      const r = await api.runDoctor(true, false);
      setAuthRes(r);
      if (r.data?.checks) {
        const allOk = r.data.checks.every((c: any) => c.ok);
        if (allOk) toast.success(locale === "zh-CN" ? "鉴权握手全部通过" : "Auth checks passed");
        else toast.warning(locale === "zh-CN" ? "部分鉴权测试未通过，请查看详情。" : "Some auth checks failed");
      }
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="p-6">
      <PageHeader
        title={t("nav.diagnostics")}
        subtitle={
          locale === "zh-CN"
            ? "检查本机截屏、悬浮窗、输入监听与模型接口连通性，查看守护进程运行日志"
            : "Check capture, overlay, input monitoring and model connectivity"
        }
        actions={
          <button
            className="btn-danger"
            disabled={!connected}
            onClick={() => runControl("stop")}
          >
            停止当前桌面任务
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 mb-5">
        {/* Self check */}
        <div className="card flex flex-col p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl p-2 bg-brand-soft">
                <ShieldCheck size={18} className="text-brand-c" />
              </div>
              <div>
                <div className="text-sm font-semibold">{locale === "zh-CN" ? "本机环境与悬浮窗自检" : "Local Self-Check"}</div>
                <div className="text-[11px] subtle">deskdive self-check</div>
              </div>
            </div>
            {selfRes && (
              <ToneBadge tone={selfRes.ok ? "green" : "red"}>
                {selfRes.ok ? (locale === "zh-CN" ? "通过" : "Pass") : (locale === "zh-CN" ? "未通过" : "Failed")}
              </ToneBadge>
            )}
          </div>
          <p className="mt-3 text-xs muted leading-relaxed flex-1">
            {locale === "zh-CN"
              ? "测试桌面截屏、HUD 渲染与抓帧排除、物理键鼠监听是否正常，不调用任何云端模型。自检瞬间屏幕角落可能出现悬浮窗，属正常现象。"
              : "Tests screen capture, overlay and input monitor without calling cloud models."}
          </p>
          <button className="btn-primary mt-4" onClick={runSelf} disabled={selfBusy}>
            {selfBusy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
            {selfBusy ? (locale === "zh-CN" ? "正在自检…" : "Checking…") : (locale === "zh-CN" ? "运行本机自检" : "Run self-check")}
          </button>
          {selfRes && (
            <div className="mt-4 space-y-2 border-t pt-3" style={{ borderColor: "var(--border)" }}>
              {selfRes.data && typeof selfRes.data === "object" && "captured" in selfRes.data ? (
                [
                  ["captured", locale === "zh-CN" ? "桌面画面截取" : "Screen capture"],
                  ["hud_visible", locale === "zh-CN" ? "悬浮窗渲染" : "HUD visibility"],
                  ["capture_excluded", locale === "zh-CN" ? "抓帧排除悬浮窗" : "HUD excluded from capture"],
                  ["monitor_healthy", locale === "zh-CN" ? "物理输入监听" : "Input monitor health"],
                ].map(([k, label]) => (
                  <CheckRow key={String(k)} ok={!!selfRes.data[k]} label={String(label)} detail={selfRes.data[k] ? "正常 (OK)" : "异常 (Failed)"} />
                ))
              ) : (
                <div className="text-xs text-red-c">{selfRes.raw || selfRes.stderr || selfRes.data?.detail || (locale === "zh-CN" ? "自检返回异常" : "Check failed")}</div>
              )}
            </div>
          )}
        </div>

        {/* Doctor */}
        <div className="card flex flex-col p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl p-2 bg-blue-soft">
                <Activity size={18} className="text-blue-c" />
              </div>
              <div>
                <div className="text-sm font-semibold">{locale === "zh-CN" ? "环境与模型路由诊断" : "Doctor Diagnostics"}</div>
                <div className="text-[11px] subtle">deskdive doctor</div>
              </div>
            </div>
            {docRes?.data?.status && (
              <ToneBadge tone={docRes.data.status === "ok" ? "green" : "amber"}>
                {docRes.data.status === "ok" ? (locale === "zh-CN" ? "状态良好" : "OK") : String(docRes.data.status)}
              </ToneBadge>
            )}
          </div>
          <p className="mt-3 text-xs muted leading-relaxed flex-1">
            {locale === "zh-CN"
              ? "检查物理输入、键鼠注入、显示器分辨率与 DPI、截屏排除、录制编码器及当前活动模型配置。"
              : "Inspects input, monitors, capture exclusion, recording and model config."}
          </p>
          <div className="mt-3">
            <Toggle
              label={locale === "zh-CN" ? "同时检查未激活的路由" : "Include inactive routes"}
              checked={allRoutes}
              onChange={setAllRoutes}
            />
          </div>
          <button className="btn-secondary mt-3" onClick={runDoc} disabled={docBusy}>
            {docBusy ? <Loader2 size={14} className="animate-spin" /> : <Activity size={14} />}
            {docBusy ? (locale === "zh-CN" ? "正在诊断…" : "Running…") : (locale === "zh-CN" ? "运行完整诊断" : "Run doctor")}
          </button>
        </div>

        {/* Auth doctor */}
        <div className="card flex flex-col p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl p-2 bg-green-soft">
                <KeyRound size={18} className="text-green-c" />
              </div>
              <div>
                <div className="text-sm font-semibold">{locale === "zh-CN" ? "API 密钥与实时握手测试" : "Auth & Realtime Probe"}</div>
                <div className="text-[11px] subtle">deskdive doctor --auth</div>
              </div>
            </div>
          </div>
          <p className="mt-3 text-xs muted leading-relaxed flex-1">
            {locale === "zh-CN"
              ? "使用已保存的 API Key 向已配置的模型接口发起真实鉴权握手，可验证密钥是否正确、网络代理是否可达（可能产生极少量测试流量）。"
              : "Performs an authenticated handshake using your stored API keys."}
          </p>
          <button className="btn-secondary mt-4" onClick={runAuth} disabled={authBusy}>
            {authBusy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}
            {authBusy ? (locale === "zh-CN" ? "正在握手测试…" : "Probing…") : (locale === "zh-CN" ? "运行鉴权测试" : "Run auth test")}
          </button>
          {authRes && (
            <div className="mt-3 text-xs">
              <ResultSummary res={authRes} locale={locale} />
            </div>
          )}
        </div>
      </div>

      {/* Detailed doctor results */}
      {(docRes || selfRes || authRes) && (
        <div className="space-y-4 mb-5">
          {docRes && <DoctorResultCard title={locale === "zh-CN" ? "完整诊断结果明细" : "Doctor Results"} res={docRes} rawOpen={!!showRaw.doc} onToggleRaw={() => setShowRaw((p) => ({ ...p, doc: !p.doc }))} locale={locale} />}
          {authRes && (
            <DoctorResultCard title={locale === "zh-CN" ? "鉴权握手测试结果明细" : "Auth Probe Details"} res={authRes} rawOpen={!!showRaw.auth} onToggleRaw={() => setShowRaw((p) => ({ ...p, auth: !p.auth }))} locale={locale} />
          )}
          {selfRes && (
            <div className="card p-4 flex items-center justify-between">
              <span className="text-xs muted">{locale === "zh-CN" ? "本机自检原始输出" : "Raw self-check output"}</span>
              <button className="btn-ghost btn-sm" onClick={() => setShowRaw((p) => ({ ...p, self: !p.self }))}>
                {showRaw.self ? (locale === "zh-CN" ? "收起" : "Hide") : (locale === "zh-CN" ? "查看原始 JSON" : "View JSON")}
              </button>
            </div>
          )}
          {showRaw.self && selfRes && (
            <pre className="card p-4 overflow-auto max-h-64 mono text-xs select-text">{JSON.stringify(selfRes.data ?? selfRes.raw, null, 2)}</pre>
          )}
        </div>
      )}

      {/* Logs & system info */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <div className="card p-5 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="section-title">
              <FileText size={15} className="text-brand-c" />
              {locale === "zh-CN" ? "守护进程日志（最近 200 行）" : "Daemon Logs"}
            </div>
            <div className="flex items-center gap-2">
              <Toggle checked={autoLogs} onChange={setAutoLogs} label={locale === "zh-CN" ? "自动刷新" : "Auto"} />
              <button className="btn-secondary btn-sm" onClick={() => loadLogs(false)} disabled={logsBusy}>
                <RefreshCw size={12} className={logsBusy ? "animate-spin" : ""} />
                {t("common.refresh")}
              </button>
              {sysInfo?.runDir && (
                <button className="btn-secondary btn-sm" onClick={() => api.openPath(sysInfo.runDir)}>
                  <FolderOpen size={12} />
                </button>
              )}
            </div>
          </div>
          <div className="h-64 overflow-y-auto rounded-xl border bg-[#090B0F] p-3 mono text-[11.5px] leading-relaxed text-slate-300 select-text" style={{ borderColor: "var(--border)" }}>
            {logs.length === 0 ? (
              <span className="text-slate-500">
                {locale === "zh-CN" ? "暂无日志记录（启动守护进程后日志会写入 daemon.log）。" : "No logs yet."}
              </span>
            ) : (
              logs.map((line, i) => (
                <div key={i} className={line.includes("ERROR") ? "text-red-400" : line.includes("WARN") ? "text-amber-300" : ""}>
                  {line}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card p-5 lg:col-span-2">
          <div className="section-title mb-3">
            <Cpu size={15} className="text-brand-c" />
            {locale === "zh-CN" ? "系统与文件路径信息" : "System & Paths"}
          </div>
          <div className="space-y-2.5 text-xs">
            <InfoRow label={locale === "zh-CN" ? "版本" : "Version"} value={`v${sysInfo?.version ?? "0.4.2"} (${sysInfo?.os} ${sysInfo?.arch})`} />
            <InfoRow label={locale === "zh-CN" ? "系统区域" : "System locale"} value={sysInfo?.systemLocale ?? "zh-CN"} />
            <InfoRow label={locale === "zh-CN" ? "配置文件" : "Config file"} value={sysInfo?.configPath ?? ""} onOpen={() => sysInfo?.configPath && api.openPath(sysInfo.configPath)} copy={sysInfo?.configPath} />
            <InfoRow label={locale === "zh-CN" ? "数据目录" : "Data directory"} value={sysInfo?.configDir ?? ""} onOpen={() => sysInfo?.configDir && api.openPath(sysInfo.configDir)} copy={sysInfo?.configDir} />
            <InfoRow label="deskdive.exe" value={sysInfo?.daemonBin ?? ""} badge={sysInfo?.daemonBinExists ? "已找到" : "未找到"} badgeTone={sysInfo?.daemonBinExists ? "green" : "red"} />
          </div>
        </div>
      </div>
    </div>
  );
}

function CheckRow({ ok, label, detail }: { ok: boolean; label: string; detail?: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg bg-[var(--bg-input)] px-3 py-2 border" style={{ borderColor: "var(--border)" }}>
      {ok ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-green-c" /> : <XCircle size={15} className="mt-0.5 shrink-0 text-red-c" />}
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium">{label}</div>
        {detail && <div className="mt-0.5 text-[11px] muted break-words select-text">{detail}</div>}
      </div>
    </div>
  );
}

function ResultSummary({ res, locale }: { res: any; locale: string }) {
  const checks = res?.data?.checks;
  if (Array.isArray(checks)) {
    const okCount = checks.filter((c: any) => c.ok).length;
    return (
      <div className="rounded-xl bg-[var(--bg-input)] px-3 py-2 text-xs muted">
        {locale === "zh-CN" ? `通过 ${okCount} / ${checks.length} 项检查` : `${okCount}/${checks.length} passed`}
      </div>
    );
  }
  return (
    <div className="rounded-xl bg-red-soft px-3 py-2 text-xs break-words">
      {res?.data?.detail || res?.raw || res?.stderr || (locale === "zh-CN" ? "请求未成功完成" : "Failed")}
    </div>
  );
}

function DoctorResultCard({
  title,
  res,
  rawOpen,
  onToggleRaw,
  locale,
}: {
  title: string;
  res: any;
  rawOpen: boolean;
  onToggleRaw: () => void;
  locale: string;
}) {
  const checks = res?.data?.checks;
  const nextSteps = res?.data?.next_steps;
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="section-title">{title}</div>
        <button className="btn-ghost btn-sm text-xs" onClick={onToggleRaw}>
          {rawOpen ? (locale === "zh-CN" ? "隐藏原始输出" : "Hide raw") : (locale === "zh-CN" ? "查看原始输出" : "View raw")}
        </button>
      </div>

      {rawOpen && (
        <pre className="mb-3 overflow-auto max-h-60 rounded-xl bg-[var(--bg-input)] p-3 mono text-xs select-text">
          {JSON.stringify(res.data ?? { stdout: res.raw, stderr: res.stderr }, null, 2)}
        </pre>
      )}

      {Array.isArray(checks) && checks.length > 0 ? (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {checks.map((c: any, i: number) => (
            <div key={i} className="rounded-xl border p-3" style={{ borderColor: "var(--border)", background: "var(--bg-input)" }}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {c.ok ? <CheckCircle2 size={14} className="text-green-c" /> : <AlertCircle size={14} className="text-red-c" />}
                  <span>{checkNameZh(c.name, locale)}</span>
                </div>
                <ToneBadge tone={c.ok ? "green" : "red"}>{c.ok ? (locale === "zh-CN" ? "正常" : "OK") : (locale === "zh-CN" ? "需处理" : "Issue")}</ToneBadge>
              </div>
              {c.detail && <p className="mt-1.5 text-[11px] muted select-text">{detailZh(c.detail, locale)}</p>}
              {c.fix && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-card)] px-2.5 py-1.5 border" style={{ borderColor: "var(--border)" }}>
                  <span className="mono text-[10.5px] text-blue-c truncate select-text" title={String(c.fix)}>{c.fix}</span>
                  <CopyButton text={String(c.fix)} small label="" />
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl bg-red-soft p-3 text-xs break-words select-text">
          {res?.data?.detail || res?.stderr || res?.raw || (locale === "zh-CN" ? "诊断命令未返回标准检查项。" : "No checks returned.")}
        </div>
      )}

      {Array.isArray(nextSteps) && nextSteps.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs muted">
          <span>{locale === "zh-CN" ? "建议后续步骤：" : "Next steps:"}</span>
          {nextSteps.map((cmd: string, i: number) => (
            <span key={i} className="badge bg-[var(--bg-input)] mono border" style={{ borderColor: "var(--border)" }}>
              {cmd}
              <span className="ml-1"><CopyButton text={cmd} small label="" /></span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function InfoRow({
  label,
  value,
  onOpen,
  copy,
  badge,
  badgeTone,
}: {
  label: string;
  value: string;
  onOpen?: () => void;
  copy?: string;
  badge?: string;
  badgeTone?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="muted shrink-0">{label}</span>
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="mono text-[11px] truncate" title={value}>{value}</span>
        {badge && <ToneBadge tone={badgeTone}>{badge}</ToneBadge>}
        {onOpen && (
          <button className="btn-ghost h-6 w-6 p-0 rounded-md" onClick={onOpen} title="打开">
            <FolderOpen size={12} />
          </button>
        )}
        {copy && <CopyButton text={copy} small label="" />}
      </div>
    </div>
  );
}

function checkNameZh(name: string, locale: string): string {
  if (locale !== "zh-CN") return name;
  const exact: Record<string, string> = {
    "Physical input monitoring": "物理输入监听",
    "Input injection": "键鼠模拟注入",
    "HUD scale": "悬浮窗缩放比例",
    "Capture exclusion": "悬浮窗抓帧排除",
    "Screen recording": "屏幕录制编码器",
    "Capture": "屏幕抓取",
    "HUD": "悬浮状态窗",
  };
  if (exact[name]) return exact[name];
  if (name.startsWith("Monitor ")) return `显示器 ${name.slice("Monitor ".length)}`;
  if (name.startsWith("Audio")) return `音频设备 ${name.slice(5)}`;
  if (name.startsWith("Brain")) return `主模型（Brain） ${name.slice(5)}`;
  if (name.startsWith("Speech")) return `语音识别 ${name.slice(6)}`;
  return name;
}

function detailZh(detail: string, locale: string): string {
  if (locale !== "zh-CN") return detail;
  const exact: Record<string, string> = {
    active: "监听正常 (active)",
    available: "可用 (available)",
    "Media Foundation H.264": "Media Foundation H.264 硬件/系统编码器",
    "Native capture cycle check": "原生抓帧排除循环自检通过",
  };
  if (exact[detail]) return exact[detail];
  return detail.replace(/primary/g, "主显示器");
}
