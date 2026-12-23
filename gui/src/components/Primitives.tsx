import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Info,
  X,
} from "lucide-react";
import { useI18n } from "../i18n";

export function LogoMark({
  size = 28,
  glow = false,
}: {
  size?: number;
  glow?: boolean;
}) {
  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center rounded-[24%] overflow-hidden"
      style={{
        width: size,
        height: size,
        background: "linear-gradient(135deg, #F47850 0%, #E04E28 55%, #C93A19 100%)",
        boxShadow: glow
          ? "0 0 28px rgba(238, 90, 54, 0.45)"
          : "0 2px 8px -2px rgba(238, 90, 54, 0.4)",
      }}
    >
      <svg
        viewBox="0 0 36 36"
        width={size * 0.82}
        height={size * 0.82}
        fill="none"
      >
        <polygon points="20,5 5,22 21,18" fill="#FFD6C6" />
        <polygon points="20,5 21,18 32,31" fill="#FFFFFF" />
      </svg>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  disabled = false,
  label,
  desc,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label?: string;
  desc?: string;
}) {
  const btn = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={`relative inline-flex h-5.5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40 ${
        checked ? "bg-brand-500" : "bg-[var(--border-strong)]"
      }`}
      style={{ height: 22 }}
    >
      <span
        className={`inline-block h-[16px] w-[16px] rounded-full bg-white shadow transition-transform duration-200 ${
          checked ? "translate-x-[21px]" : "translate-x-[3px]"
        }`}
      />
    </button>
  );
  if (!label && !desc) return btn;
  return (
    <div className="flex items-center justify-between gap-4 py-1.5">
      <div className="min-w-0">
        {label && <div className="text-[13px] font-medium">{label}</div>}
        {desc && <div className="mt-0.5 text-xs muted leading-relaxed">{desc}</div>}
      </div>
      {btn}
    </div>
  );
}

export function Select({
  value,
  onChange,
  options,
  disabled = false,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string; disabled?: boolean }>;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={`relative inline-block ${className}`}>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="input h-9 appearance-none cursor-pointer pr-8 py-0 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={14}
        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 subtle"
      />
    </div>
  );
}

export function ToneBadge({
  tone = "muted",
  children,
  dot = false,
  className = "",
}: {
  tone?: string;
  children: React.ReactNode;
  dot?: boolean;
  className?: string;
}) {
  const cls =
    tone === "green"
      ? "bg-green-soft"
      : tone === "amber"
      ? "bg-amber-soft"
      : tone === "red"
      ? "bg-red-soft"
      : tone === "blue"
      ? "bg-blue-soft"
      : tone === "brand"
      ? "bg-brand-soft"
      : "bg-[var(--bg-elevated)] muted";
  const dotColor =
    tone === "green"
      ? "bg-emerald-400"
      : tone === "amber"
      ? "bg-amber-400"
      : tone === "red"
      ? "bg-red-400"
      : tone === "blue"
      ? "bg-blue-400"
      : tone === "brand"
      ? "bg-brand-500"
      : "bg-gray-400";
  return (
    <span className={`badge ${cls} ${className}`}>
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />}
      {children}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth = "max-w-xl",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 animate-fade-up"
      style={{ background: "var(--overlay-bg)", backdropFilter: "blur(6px)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`card flex max-h-[88vh] w-full ${maxWidth} flex-col overflow-hidden rounded-2xl`}
        style={{ background: "var(--bg-card)" }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b px-5 py-4" style={{ borderColor: "var(--border)" }}>
          <div>
            <h3 className="text-[15px] font-semibold">{title}</h3>
            {subtitle && <p className="mt-1 text-xs muted leading-relaxed">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 muted hover:bg-[var(--bg-elevated)] hover:text-[var(--text)] transition"
            aria-label="close"
          >
            <X size={17} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2.5 border-t px-5 py-3.5" style={{ borderColor: "var(--border)" }}>
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmText,
  cancelText,
  danger = false,
  loading = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      maxWidth="max-w-md"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose} disabled={loading}>
            {cancelText ?? t("common.cancel")}
          </button>
          <button
            className={danger ? "btn-danger" : "btn-primary"}
            onClick={onConfirm}
            disabled={loading}
          >
            {confirmText ?? t("common.confirm")}
          </button>
        </>
      }
    >
      <div className="text-[13px] leading-relaxed muted whitespace-pre-line">{description}</div>
    </Modal>
  );
}

// ---------------- Toasts ----------------

interface ToastItem {
  id: number;
  type: "success" | "error" | "info" | "warning";
  text: string;
}

interface ToastApi {
  success: (text: string) => void;
  error: (text: string) => void;
  info: (text: string) => void;
  warning: (text: string) => void;
}

const ToastCtx = createContext<ToastApi>({
  success: () => {},
  error: () => {},
  info: () => {},
  warning: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(1);
  const push = useCallback((type: ToastItem["type"], text: string) => {
    if (!text) return;
    const id = counter.current++;
    setItems((prev) => [...prev.slice(-4), { id, type, text }]);
    const ttl = type === "error" ? 6500 : 3600;
    window.setTimeout(() => {
      setItems((prev) => prev.filter((x) => x.id !== id));
    }, ttl);
  }, []);
  const apiRef = useMemo(
    () => ({
      success: (s: string) => push("success", s),
      error: (s: string) => push("error", s),
      info: (s: string) => push("info", s),
      warning: (s: string) => push("warning", s),
    }),
    [push]
  );
  return (
    <ToastCtx.Provider value={apiRef}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed right-4 top-12 z-[120] flex w-[380px] max-w-[calc(100vw-32px)] flex-col gap-2">
          {items.map((item) => {
            const Icon =
              item.type === "success"
                ? CheckCircle2
                : item.type === "error"
                ? AlertCircle
                : item.type === "warning"
                ? AlertTriangle
                : Info;
            const color =
              item.type === "success"
                ? "var(--green)"
                : item.type === "error"
                ? "var(--red)"
                : item.type === "warning"
                ? "var(--amber)"
                : "var(--blue)";
            return (
              <div
                key={item.id}
                className="pointer-events-auto card flex items-start gap-3 px-3.5 py-3 animate-fade-up"
                style={{
                  background: "var(--bg-card)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "0 12px 32px -12px rgba(0,0,0,0.45)",
                }}
              >
                <Icon size={17} style={{ color, flexShrink: 0, marginTop: 1 }} />
                <div className="min-w-0 flex-1 break-words text-xs leading-relaxed" style={{ userSelect: "text" }}>
                  {item.text}
                </div>
                <button
                  onClick={() => setItems((p) => p.filter((x) => x.id !== item.id))}
                  className="subtle hover:text-[var(--text)]"
                >
                  <X size={13} />
                </button>
              </div>
            );
          })}
        </div>,
        document.body
      )}
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}

export function CopyButton({
  text,
  label,
  small = false,
}: {
  text: string;
  label?: string;
  small?: boolean;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button
      type="button"
      onClick={onCopy}
      className={small ? "btn-ghost btn-sm" : "btn-secondary btn-sm"}
      title={t("common.copy")}
    >
      {copied ? <Check size={13} className="text-green-c" /> : <Copy size={13} />}
      {(label ?? (copied ? t("common.copied") : t("common.copy"))) && (
        <span>{label ?? (copied ? t("common.copied") : t("common.copy"))}</span>
      )}
    </button>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-[21px] font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-xs muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
