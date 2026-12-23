import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Brain,
  Database,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../api";
import { friendlyError, useI18n } from "../i18n";
import { PageHeader, ToneBadge, useToast } from "../components/Primitives";
import type { MemoryInfo } from "../types";

export default function MemoryPage() {
  const { t, locale } = useI18n();
  const toast = useToast();

  const [mem, setMem] = useState<MemoryInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [entry, setEntry] = useState("");
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState("");
  const [confirmIdx, setConfirmIdx] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const m = await api.memoryList();
      setMem(m);
    } catch (e) {
      toast.error(friendlyError(e, locale));
    } finally {
      setLoading(false);
    }
  }, [toast, locale]);

  useEffect(() => {
    load();
  }, [load]);

  const add = async () => {
    const clean = entry.trim();
    if (!clean) return;
    if (clean.includes("\n") || clean.includes("\r")) {
      toast.warning(locale === "zh-CN" ? "每条记忆需为单行文本，请去掉换行后再添加。" : "Memory entries must be single-line.");
      return;
    }
    setAdding(true);
    try {
      const next = await api.memoryAdd(clean);
      setMem(next);
      setEntry("");
      toast.success(locale === "zh-CN" ? "已添加记忆并同步到当前会话。" : "Memory added.");
    } catch (e: any) {
      const raw = String(e?.message ?? "");
      if (raw.includes("secret") || raw.includes("token") || raw.includes("memory") || raw.includes("sensitive")) {
        toast.error(
          locale === "zh-CN"
            ? "写入被拒绝：记忆条目可能包含疑似密钥、令牌或文件路径等敏感内容，为保护隐私不允许存入记忆。"
            : raw
        );
      } else {
        toast.error(friendlyError(e, locale));
      }
    } finally {
      setAdding(false);
    }
  };

  const remove = async (index: number) => {
    if (!mem) return;
    setDeleting(true);
    try {
      const next = await api.memoryForget(index, mem.revision);
      setMem(next);
      setConfirmIdx(null);
      toast.success(locale === "zh-CN" ? "记忆条目已删除。" : "Entry deleted.");
    } catch (e: any) {
      if (e?.code === "already_exists") {
        await load();
        toast.warning(locale === "zh-CN" ? "记忆列表已被其他进程修改，已为你刷新。" : "Memory changed, reloaded.");
      } else {
        toast.error(friendlyError(e, locale));
      }
      setConfirmIdx(null);
    } finally {
      setDeleting(false);
    }
  };

  const entries = (mem?.entries ?? []).map((text, index) => ({ text, index })).filter((x) =>
    !filter.trim() ? true : x.text.toLowerCase().includes(filter.trim().toLowerCase())
  );

  return (
    <div className="p-6">
      <PageHeader
        title={t("nav.memory")}
        subtitle={
          locale === "zh-CN"
            ? "持久化参考记忆会在会话开始时提供给主模型，例如你的常用目录、偏好设置或项目背景"
            : "Persistent reference memory available to the Brain model"
        }
        actions={
          <>
            {mem && (
              <ToneBadge tone={mem.online ? "green" : "blue"} dot>
                {mem.online
                  ? locale === "zh-CN" ? "实时同步守护进程" : "Synced with daemon"
                  : locale === "zh-CN" ? "本地文件模式（守护进程未运行）" : "Local file mode"}
              </ToneBadge>
            )}
            <button className="btn-secondary" onClick={() => api.memoryReload().then(setMem).catch(() => load())}>
              <RefreshCw size={14} />
              {locale === "zh-CN" ? "重新加载" : "Reload"}
            </button>
          </>
        }
      />

      <div className="card p-5 mb-5">
        <div className="flex items-center justify-between mb-3">
          <div className="section-title">
            <Plus size={15} className="text-brand-c" />
            {locale === "zh-CN" ? "添加一条记忆" : "Add memory"}
          </div>
          {mem && (
            <span className="text-[11px] subtle">
              {locale === "zh-CN" ? "配置档案：" : "Profile: "}
              <span className="mono">{mem.profile}</span> · rev {mem.revision}
            </span>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            className="input"
            value={entry}
            onChange={(e) => setEntry(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) add();
            }}
            placeholder={
              locale === "zh-CN"
                ? "例如：我的工作项目都在 D:\\Projects 目录下，优先使用简体中文回复。"
                : "e.g. My projects live in ~/work"
            }
          />
          <button className="btn-primary shrink-0" disabled={adding || !entry.trim()} onClick={add}>
            {adding ? <Loader2 size={14} className="animate-spin" /> : <Plus size={15} />}
            {t("common.save")}
          </button>
        </div>
        <p className="mt-2.5 text-[11px] subtle flex items-center gap-1.5">
          <AlertCircle size={12} className="shrink-0" />
          {locale === "zh-CN"
            ? "安全限制：每条为单行文本，系统会自动拒绝疑似密码、API Key 等敏感字符串。"
            : "Secrets and keys are automatically rejected."}
        </p>
      </div>

      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Database size={15} className="text-brand-c" />
          <span className="text-sm font-semibold">{locale === "zh-CN" ? "记忆条目" : "Entries"}</span>
          <span className="badge bg-[var(--bg-elevated)] muted">{mem?.entries.length ?? 0}</span>
        </div>
        <div className="relative w-full sm:w-64">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 subtle" />
          <input
            className="input pl-8 py-1.5 text-xs"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={locale === "zh-CN" ? "筛选记忆内容…" : "Filter entries…"}
          />
          {filter && (
            <button
              className="absolute right-2.5 top-1/2 -translate-y-1/2 subtle"
              onClick={() => setFilter("")}
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {loading && !mem ? (
        <div className="card flex items-center justify-center gap-2 p-12 text-xs muted">
          <Loader2 size={15} className="animate-spin" /> {t("common.loading")}
        </div>
      ) : entries.length === 0 ? (
        <div className="card p-12 text-center">
          <Brain size={32} className="mx-auto text-brand-c opacity-50" />
          <p className="mt-3 text-xs muted">
            {filter
              ? locale === "zh-CN" ? "没有匹配筛选条件的记忆。" : "No matches."
              : locale === "zh-CN" ? "记忆库还是空的，添加一条常用偏好让 DeskDive 更懂你。" : "Memory is empty."}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map(({ text, index }) => (
            <div key={`${index}-${text.slice(0, 8)}`} className="card p-3.5">
              <div className="flex items-start gap-3">
                <span className="mono mt-0.5 flex h-6 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[11px] muted">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1 break-words text-[13px] leading-relaxed" style={{ userSelect: "text" }}>
                  {text}
                </div>
                {confirmIdx !== index && (
                  <button
                    className="btn-ghost btn-sm h-7 w-7 shrink-0 p-0 hover:text-red-c"
                    onClick={() => setConfirmIdx(index)}
                    title={t("common.delete")}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
              {confirmIdx === index && (
                <div className="mt-2.5 flex items-center justify-end gap-2 border-t pt-2.5" style={{ borderColor: "var(--border)" }}>
                  <span className="mr-auto text-xs text-amber-c">{locale === "zh-CN" ? "确认删除这条记忆？" : "Delete this entry?"}</span>
                  <button className="btn-secondary btn-sm" onClick={() => setConfirmIdx(null)}>
                    {t("common.cancel")}
                  </button>
                  <button className="btn-danger btn-sm" disabled={deleting} onClick={() => remove(index)}>
                    {deleting ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                    {t("common.delete")}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
