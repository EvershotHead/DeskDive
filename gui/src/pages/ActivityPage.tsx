import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Coins,
  History,
  Image as ImageIcon,
  Play,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { api, fmtDateTime, fmtDurationMs, fmtNum, fmtUsd } from "../api";
import { friendlyError, roleName, stateLabel, useI18n } from "../i18n";
import { useApp } from "../context/AppContext";
import { PageHeader, ToneBadge, useToast } from "../components/Primitives";
import type { UsageResponse } from "../types";

export default function ActivityPage() {
  const { connected } = useApp();
  const { t, locale } = useI18n();
  const toast = useToast();

  const [days, setDays] = useState(7);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [replayingKey, setReplayingKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [u, h] = await Promise.all([
        api.getUsage(days),
        api.getHistory(days).catch(() => []),
      ]);
      setUsage(u);
      setHistory(Array.isArray(h) ? h : []);
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setLoading(false);
    }
  }, [days, toast, locale]);

  useEffect(() => {
    load();
  }, [load]);

  const summary = usage?.summary;
  const totalTokens = (summary?.input_tokens ?? 0) + (summary?.output_tokens ?? 0);

  const chartData = useMemo(() => {
    const map = new Map<string, any>();
    for (const d of usage?.daily ?? []) map.set(d.date, d);
    const out: Array<{ date: string; short: string; tokens: number; input: number; output: number; micro: number }> = [];
    const now = Date.now();
    for (let i = days - 1; i >= 0; i--) {
      const ts = now - i * 86_400_000;
      const iso = new Date(ts).toISOString().slice(0, 10);
      const rec = map.get(iso);
      out.push({
        date: iso,
        short: iso.slice(5),
        tokens: rec?.tokens ?? 0,
        input: rec?.inputTokens ?? 0,
        output: rec?.outputTokens ?? 0,
        micro: rec?.microUsd ?? 0,
      });
    }
    return out;
  }, [usage, days]);

  const maxBar = Math.max(1, ...chartData.map((d) => d.tokens));

  const replay = async (r: any) => {
    const key = `${r.session_id}-${r.timestamp_ms}`;
    setReplayingKey(key);
    try {
      await api.replayHistory(r.session_id, r.timestamp_ms);
      toast.success(
        locale === "zh-CN"
          ? "已在屏幕悬浮层回放该次操作轨迹（仅视觉演示，不会真实点击鼠标）。"
          : "Visual replay started on the HUD."
      );
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setReplayingKey(null);
    }
  };

  return (
    <div className="p-6">
      <PageHeader
        title={t("nav.activity")}
        subtitle={
          locale === "zh-CN"
            ? "本地账本记录的模型 Token 消耗、估算费用与每次桌面执行的操作轨迹"
            : "Local token/cost ledger and recorded desktop action traces"
        }
        actions={
          <>
            <div
              className="flex items-center rounded-xl border p-1"
              style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}
            >
              {[1, 7, 30].map((d) => (
                <button
                  key={d}
                  onClick={() => setDays(d)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition ${days === d ? "bg-brand-soft" : "muted"}`}
                >
                  {locale === "zh-CN" ? `近 ${d} 天` : `${d}d`}
                </button>
              ))}
            </div>
            <button className="btn-secondary" onClick={load} disabled={loading}>
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              {t("common.refresh")}
            </button>
          </>
        }
      />

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
        <KpiCard
          icon={Coins}
          title={locale === "zh-CN" ? "总 Token 消耗" : "Total tokens"}
          value={fmtNum(totalTokens)}
          sub={`${locale === "zh-CN" ? "输入" : "In"} ${fmtNum(summary?.input_tokens)} · ${locale === "zh-CN" ? "输出" : "Out"} ${fmtNum(summary?.output_tokens)}`}
        />
        <KpiCard
          icon={BarChart3}
          title={locale === "zh-CN" ? "估算模型费用" : "Estimated cost"}
          value={fmtUsd(summary?.known_micro_usd)}
          sub={
            (locale === "zh-CN" ? "约合人民币 ¥" : "≈ ¥") +
            ((summary?.known_micro_usd ?? 0) / 1_000_000 * 7.2).toFixed(2) +
            (summary?.has_unknown_pricing ? (locale === "zh-CN" ? "（部分模型未计价）" : " (partial)") : "")
          }
        />
        <KpiCard
          icon={ImageIcon}
          title={locale === "zh-CN" ? "发送画面帧数" : "Images sent"}
          value={fmtNum(summary?.images_sent)}
          sub={`${locale === "zh-CN" ? "差分跳过重复帧" : "Skipped frames"} ${fmtNum(summary?.frames_skipped)}`}
        />
        <KpiCard
          icon={Sparkles}
          title={locale === "zh-CN" ? "缓存命中 Token" : "Cached tokens"}
          value={fmtNum(summary?.cached_tokens)}
          sub={`${locale === "zh-CN" ? "本地决策节省调用" : "Decider calls saved"} ${fmtNum(summary?.decider_calls_saved)}`}
        />
      </div>

      {/* Daily bar chart */}
      <div className="card p-5 mb-5">
        <div className="flex items-center justify-between mb-4">
          <div className="section-title">
            <BarChart3 size={15} className="text-brand-c" />
            {locale === "zh-CN" ? "每日 Token 用量趋势" : "Daily Token Usage"}
          </div>
          <span className="text-[11px] subtle">
            {locale === "zh-CN" ? `共 ${summary?.records ?? 0} 条用量记录` : `${summary?.records ?? 0} records`}
          </span>
        </div>
        {totalTokens === 0 ? (
          <div className="flex h-36 items-center justify-center text-xs subtle">
            {locale === "zh-CN"
              ? "所选时间范围内还没有模型调用记录，去工作台发送一条指令试试吧。"
              : "No usage recorded in this period."}
          </div>
        ) : (
          <div className="flex h-44 items-end gap-1.5 px-1">
            {chartData.map((d) => {
              const h = d.tokens > 0 ? Math.max(8, Math.round((d.tokens / maxBar) * 130)) : 2;
              return (
                <div key={d.date} className="group flex flex-1 flex-col items-center gap-1.5">
                  <div className="flex h-[136px] w-full items-end justify-center">
                    <div
                      className="w-full max-w-[34px] rounded-t-md transition-all duration-300 group-hover:brightness-110"
                      title={`${d.date}\n总 Token：${d.tokens.toLocaleString()}\n输入：${d.input.toLocaleString()} · 输出：${d.output.toLocaleString()}\n估算费用：${fmtUsd(d.micro)}`}
                      style={{
                        height: h,
                        background: d.tokens > 0 ? "linear-gradient(180deg, #F47850 0%, #D94E28 100%)" : "var(--bg-elevated)",
                        opacity: d.tokens > 0 ? 1 : 0.6,
                      }}
                    />
                  </div>
                  <span className="mono text-[9.5px] subtle truncate max-w-full">
                    {days <= 7 || chartData.indexOf(d) % 2 === 0 ? d.short : ""}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* By-route breakdown */}
      {(summary?.by_route?.length ?? 0) > 0 && (
        <div className="card mb-5 overflow-hidden">
          <div className="border-b px-5 py-3.5 flex items-center justify-between" style={{ borderColor: "var(--border)" }}>
            <span className="section-title">
              <Activity size={15} className="text-brand-c" />
              {locale === "zh-CN" ? "按角色与模型统计" : "Breakdown by Route"}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left subtle" style={{ borderColor: "var(--border)" }}>
                  <th className="px-5 py-2.5 font-medium">{locale === "zh-CN" ? "角色" : "Role"}</th>
                  <th className="px-3 py-2.5 font-medium">{locale === "zh-CN" ? "供应商" : "Provider"}</th>
                  <th className="px-3 py-2.5 font-medium">{locale === "zh-CN" ? "模型" : "Model"}</th>
                  <th className="px-3 py-2.5 font-medium text-right">{locale === "zh-CN" ? "输入" : "Input"}</th>
                  <th className="px-3 py-2.5 font-medium text-right">{locale === "zh-CN" ? "缓存" : "Cached"}</th>
                  <th className="px-3 py-2.5 font-medium text-right">{locale === "zh-CN" ? "输出" : "Output"}</th>
                  <th className="px-5 py-2.5 font-medium text-right">{locale === "zh-CN" ? "费用" : "Cost"}</th>
                </tr>
              </thead>
              <tbody>
                {summary?.by_route.map((r, i) => (
                  <tr key={i} className="border-b last:border-0" style={{ borderColor: "var(--border)" }}>
                    <td className="px-5 py-2.5">{roleName(r.role, locale)}</td>
                    <td className="px-3 py-2.5 mono">{r.provider}</td>
                    <td className="px-3 py-2.5 mono">{r.model}</td>
                    <td className="px-3 py-2.5 mono text-right">{r.input_tokens.toLocaleString()}</td>
                    <td className="px-3 py-2.5 mono text-right">{r.cached_tokens.toLocaleString()}</td>
                    <td className="px-3 py-2.5 mono text-right">{r.output_tokens.toLocaleString()}</td>
                    <td className="px-5 py-2.5 mono text-right">{fmtUsd(r.known_micro_usd)}{r.has_unknown_pricing ? "*" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* History */}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[14px] font-semibold">
          {locale === "zh-CN" ? "桌面操作历史记录" : "Desktop History"}
          <span className="ml-2 badge bg-[var(--bg-elevated)] muted">{history.length}</span>
        </h2>
        <span className="text-[11px] subtle">
          {locale === "zh-CN" ? "点击记录可查看详细动作步骤与空间轨迹" : "Click a record to inspect steps"}
        </span>
      </div>

      {history.length === 0 ? (
        <div className="card p-10 text-center">
          <History size={30} className="mx-auto subtle opacity-60" />
          <p className="mt-2.5 text-xs muted">
            {locale === "zh-CN" ? "暂无桌面操作历史记录。" : "No desktop history records."}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {history.map((r, idx) => {
            const steps = getSteps(r);
            const isOpen = expanded === idx;
            const hasSpatial = steps.some((s: any) => s.descriptor && s.descriptor !== "non_spatial");
            const rKey = `${r.session_id}-${r.timestamp_ms}`;
            return (
              <div key={rKey} className="card overflow-hidden">
                <div
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 cursor-pointer hover:bg-[var(--bg-card-hover)] transition"
                  onClick={() => setExpanded(isOpen ? null : idx)}
                >
                  <div className="flex items-center gap-3">
                    <span className="subtle">
                      {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    </span>
                    <ToneBadge
                      tone={
                        r.state === "ready"
                          ? "green"
                          : r.state === "paused"
                          ? "amber"
                          : r.state === "terminated"
                          ? "muted"
                          : "blue"
                      }
                    >
                      {stateLabel(r.state, locale)}
                    </ToneBadge>
                    <span className="mono text-xs">{fmtDateTime(r.timestamp_ms)}</span>
                    <span className="text-[11px] subtle">
                      {locale === "zh-CN" ? "耗时" : "Elapsed"} {fmtDurationMs(r.elapsed_ms)}
                    </span>
                    {steps.length > 0 && (
                      <span className="badge bg-[var(--bg-elevated)] muted">
                        {steps.length} {locale === "zh-CN" ? "个动作" : "actions"}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <span className="mono text-[10px] subtle hidden sm:inline">
                      {String(r.session_id).slice(0, 8)}
                    </span>
                    {hasSpatial && (
                      <button
                        className="btn-secondary btn-sm"
                        disabled={!connected || replayingKey === rKey}
                        title={
                          !connected
                            ? locale === "zh-CN" ? "请先启动守护进程" : "Start daemon first"
                            : locale === "zh-CN" ? "在屏幕悬浮层回放轨迹" : "Replay on HUD"
                        }
                        onClick={() => replay(r)}
                      >
                        <Play size={12} />
                        {locale === "zh-CN" ? "轨迹回放" : "Replay"}
                      </button>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t px-4 py-3.5 flex flex-col lg:flex-row gap-4" style={{ borderColor: "var(--border)" }}>
                    <div className="flex-1 space-y-1.5">
                      {steps.length === 0 ? (
                        <p className="text-xs subtle py-2">
                          {locale === "zh-CN" ? "本次会话回合没有离散的空间操作步骤（可能为纯对话或观察）。" : "No discrete steps."}
                        </p>
                      ) : (
                        steps.slice(0, 80).map((s: any, i: number) => (
                          <div
                            key={i}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-input)] px-3 py-1.5 text-xs border"
                            style={{ borderColor: "var(--border)" }}
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="mono text-[10px] subtle w-8">#{i + 1}</span>
                              <span className="font-medium">{actionLabel(s.action, locale)}</span>
                              {s.dry_run && <ToneBadge tone="blue">演练</ToneBadge>}
                              {s.confirmed && <ToneBadge tone="amber">已人工确认</ToneBadge>}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] muted">
                              <span className="mono">+{((s.offset_ms ?? 0) / 1000).toFixed(2)}s</span>
                              <ToneBadge tone={dispositionTone(s.disposition)}>
                                {dispositionLabel(s.disposition, locale)}
                              </ToneBadge>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    {hasSpatial && (
                      <div className="shrink-0">
                        <div className="mb-1 text-[10.5px] subtle">{locale === "zh-CN" ? "屏幕坐标轨迹预览" : "Spatial trace"}</div>
                        <div className="relative h-36 w-56 overflow-hidden rounded-xl border" style={{ background: "var(--bg-input)", borderColor: "var(--border)" }}>
                          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
                            {steps.map((s: any, i: number) => {
                              const d = s.descriptor;
                              if (d && typeof d === "object" && d.vector) {
                                const from = pt(d.vector.from);
                                const to = pt(d.vector.to);
                                return (
                                  <line
                                    key={i}
                                    x1={from[0] * 100}
                                    y1={from[1] * 100}
                                    x2={to[0] * 100}
                                    y2={to[1] * 100}
                                    stroke="#EE5A36"
                                    strokeWidth="1.2"
                                    strokeDasharray="2 1.5"
                                  />
                                );
                              }
                              return null;
                            })}
                            {steps.map((s: any, i: number) => {
                              const p = extractPoint(s.descriptor);
                              if (!p) return null;
                              return (
                                <circle
                                  key={`p${i}`}
                                  cx={p[0] * 100}
                                  cy={p[1] * 100}
                                  r={s.action === "click" ? 2.4 : 1.4}
                                  fill={s.action === "click" ? "#EE5A36" : "#60A5FA"}
                                  opacity="0.9"
                                />
                              );
                            })}
                          </svg>
                        </div>
                      </div>
                    )}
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

function KpiCard({ icon: Icon, title, value, sub }: { icon: any; title: string; value: string; sub: string }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs muted">{title}</span>
        <div className="rounded-lg p-1.5 bg-brand-soft">
          <Icon size={14} />
        </div>
      </div>
      <div className="mt-2.5 text-2xl font-bold tracking-tight">{value}</div>
      <div className="mt-1 text-[11px] subtle">{sub}</div>
    </div>
  );
}

function getSteps(r: any): any[] {
  if (!r?.steps) return [];
  if (Array.isArray(r.steps)) return r.steps;
  if (Array.isArray(r.steps.steps)) return r.steps.steps;
  return [];
}

function pt(p: any): [number, number] {
  if (Array.isArray(p)) return [Number(p[0]) || 0, Number(p[1]) || 0];
  if (p && typeof p === "object") return [Number(p.x) || 0, Number(p.y) || 0];
  return [0, 0];
}

function extractPoint(d: any): [number, number] | null {
  if (d && typeof d === "object" && d.point) return pt(d.point);
  return null;
}

function actionLabel(action: string, locale: string): string {
  const zh: Record<string, string> = {
    move: "移动鼠标",
    click: "点击",
    drag: "拖拽",
    scroll: "滚动滚轮",
    key: "键盘按键",
    text: "输入文字",
    wait: "等待",
    inspect: "观察画面",
    launch: "启动应用",
    focus: "聚焦窗口",
  };
  return locale === "zh-CN" ? zh[action] ?? action : action;
}

function dispositionLabel(d: string, locale: string): string {
  const zh: Record<string, string> = {
    planned: "已规划",
    executed: "已执行",
    verified: "已验证",
    applied_unverified: "已执行(未验证)",
    blocked: "已拦截",
    cancelled: "已取消",
    failed: "失败",
  };
  return locale === "zh-CN" ? zh[d] ?? d : d;
}

function dispositionTone(d: string): string {
  if (d === "verified" || d === "executed") return "green";
  if (d === "blocked" || d === "failed") return "red";
  if (d === "cancelled") return "muted";
  return "blue";
}
