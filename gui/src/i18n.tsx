import React, { createContext, useContext, useMemo, useState } from "react";
import type {
  ExecutionModeTag,
  LocaleCode,
  PacingTag,
  SessionStateTag,
} from "./types";

const zhCN: Record<string, string> = {
  "app.name": "DeskDive",
  "app.tagline": "桌面智能体",
  "app.subtitle": "AI 驱动的跨平台桌面操作与控制工作台",

  "nav.console": "实时工作台",
  "nav.models": "模型与路由",
  "nav.activity": "用量与记录",
  "nav.memory": "记忆库",
  "nav.connect": "智能体接入",
  "nav.diagnostics": "诊断与日志",
  "nav.settings": "偏好设置",
  "nav.collapse": "收起侧栏",
  "nav.expand": "展开侧栏",

  "daemon.online": "守护进程运行中",
  "daemon.offline": "守护进程未运行",
  "daemon.start": "启动守护进程",
  "daemon.stop": "停止守护进程",
  "daemon.restart": "重启守护进程",
  "daemon.starting": "正在启动…",
  "daemon.stopping": "正在停止…",
  "daemon.restarting": "正在重启…",
  "daemon.startedOk": "守护进程已启动，桌面会话已就绪",
  "daemon.stoppedOk": "守护进程已停止",
  "daemon.restartedOk": "守护进程已重启并加载最新配置",

  "mode.standard": "标准执行",
  "mode.step_confirm": "逐步确认",
  "mode.dry_run": "模拟演练",
  "mode.guide": "仅作引导",
  "mode.standard.desc": "模型连续规划并执行动作，高危操作仍需你在屏幕悬浮卡片上确认。",
  "mode.step_confirm.desc": "每个关键动作执行前都在本地悬浮卡片等待你批准，安全可控。",
  "mode.dry_run.desc": "仅演示计划与指针轨迹，不会真正点击鼠标或输入文字。",
  "mode.guide.desc": "只提供操作指导与屏幕标注，不代替你进行任何键鼠操作。",

  "pacing.calm": "从容",
  "pacing.standard": "标准",
  "pacing.fast": "极速",
  "pacing.calm.desc": "动作节奏舒缓，便于观察每一步",
  "pacing.standard.desc": "兼顾速度与稳定的标准节奏",
  "pacing.fast.desc": "尽量缩短动作间隔（适合熟练任务）",

  "state.ready": "就绪",
  "state.listening": "聆听中",
  "state.running": "运行中",
  "state.paused": "已暂停",
  "state.editing": "编辑指令中",
  "state.reviewing": "等待确认",
  "state.terminated": "已停止",

  "common.save": "保存",
  "common.cancel": "取消",
  "common.confirm": "确认",
  "common.delete": "删除",
  "common.edit": "编辑",
  "common.close": "关闭",
  "common.refresh": "刷新",
  "common.retry": "重试",
  "common.loading": "加载中…",
  "common.copy": "复制",
  "common.copied": "已复制到剪贴板",
  "common.saved": "已保存",
  "common.all": "全部",
  "common.enable": "开启",
  "common.disable": "关闭",
  "common.none": "无",
  "common.openFolder": "打开所在目录",
  "common.optional": "可选",
  "common.required": "必填",
  "common.yes": "是",
  "common.no": "否",
  "common.expand": "展开",
  "common.collapse": "收起",

  "role.brain": "主模型",
  "role.brain.en": "Brain",
  "role.brain.desc": "理解意图、规划步骤与屏幕推理（核心必填）",
  "role.speech": "语音识别",
  "role.speech.en": "Speech",
  "role.speech.desc": "语音转文字或实时语音直通",
  "role.decide": "风险决策",
  "role.decide.en": "Decide",
  "role.decide.desc": "动作前风险判定与拦截",
  "role.motor": "动作执行",
  "role.motor.en": "Motor",
  "role.motor.desc": "将意图映射为精确键鼠动作",
  "role.verify": "结果校验",
  "role.verify.en": "Verify",
  "role.verify.desc": "校验动作后的屏幕执行结果",
};

const en: Record<string, string> = {
  "app.name": "DeskDive",
  "app.tagline": "Desktop Agent",
  "app.subtitle": "AI-powered cross-platform desktop control workstation",

  "nav.console": "Live Console",
  "nav.models": "Models & Routing",
  "nav.activity": "Usage & History",
  "nav.memory": "Memory",
  "nav.connect": "Agent Connect",
  "nav.diagnostics": "Diagnostics & Logs",
  "nav.settings": "Settings",
  "nav.collapse": "Collapse sidebar",
  "nav.expand": "Expand sidebar",

  "daemon.online": "Daemon running",
  "daemon.offline": "Daemon stopped",
  "daemon.start": "Start daemon",
  "daemon.stop": "Stop daemon",
  "daemon.restart": "Restart daemon",
  "daemon.starting": "Starting…",
  "daemon.stopping": "Stopping…",
  "daemon.restarting": "Restarting…",
  "daemon.startedOk": "Daemon started and ready",
  "daemon.stoppedOk": "Daemon stopped",
  "daemon.restartedOk": "Daemon restarted with latest config",

  "mode.standard": "Standard",
  "mode.step_confirm": "Step Confirm",
  "mode.dry_run": "Dry Run",
  "mode.guide": "Guide Only",
  "mode.standard.desc": "Runs actions continuously; high-risk actions still require local confirmation.",
  "mode.step_confirm.desc": "Every key action waits for your approval on the local HUD card.",
  "mode.dry_run.desc": "Demonstrates plan and pointer path without real clicks or typing.",
  "mode.guide.desc": "Provides guidance and annotations only; never moves your mouse.",

  "pacing.calm": "Calm",
  "pacing.standard": "Standard",
  "pacing.fast": "Fast",
  "pacing.calm.desc": "Slower pacing for easy observation",
  "pacing.standard.desc": "Balanced speed and stability",
  "pacing.fast.desc": "Minimal delay between actions",

  "state.ready": "Ready",
  "state.listening": "Listening",
  "state.running": "Running",
  "state.paused": "Paused",
  "state.editing": "Editing",
  "state.reviewing": "Confirming",
  "state.terminated": "Stopped",

  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.confirm": "Confirm",
  "common.delete": "Delete",
  "common.edit": "Edit",
  "common.close": "Close",
  "common.refresh": "Refresh",
  "common.retry": "Retry",
  "common.loading": "Loading…",
  "common.copy": "Copy",
  "common.copied": "Copied to clipboard",
  "common.saved": "Saved",
  "common.all": "All",
  "common.enable": "Enable",
  "common.disable": "Disable",
  "common.none": "None",
  "common.openFolder": "Open folder",
  "common.optional": "Optional",
  "common.required": "Required",
  "common.yes": "Yes",
  "common.no": "No",
  "common.expand": "Expand",
  "common.collapse": "Collapse",

  "role.brain": "Brain",
  "role.brain.en": "Brain",
  "role.brain.desc": "Intent understanding, planning and screen reasoning (required)",
  "role.speech": "Speech",
  "role.speech.en": "Speech",
  "role.speech.desc": "Speech-to-text or live voice passthrough",
  "role.decide": "Decide",
  "role.decide.en": "Decide",
  "role.decide.desc": "Pre-action risk admission",
  "role.motor": "Motor",
  "role.motor.en": "Motor",
  "role.motor.desc": "Grounding intents into precise mouse/keyboard actions",
  "role.verify": "Verify",
  "role.verify.en": "Verify",
  "role.verify.desc": "Verifies screen outcome after actions",
};

const dicts: Record<LocaleCode, Record<string, string>> = { "zh-CN": zhCN, en };

export function modeLabel(mode: string, locale: LocaleCode = "zh-CN"): string {
  return dicts[locale][`mode.${mode}`] ?? mode;
}
export function modeDesc(mode: string, locale: LocaleCode = "zh-CN"): string {
  return dicts[locale][`mode.${mode}.desc`] ?? "";
}
export function pacingLabel(p: string, locale: LocaleCode = "zh-CN"): string {
  return dicts[locale][`pacing.${p}`] ?? p;
}
export function stateLabel(s: string, locale: LocaleCode = "zh-CN"): string {
  return dicts[locale][`state.${s}`] ?? s;
}

export function roleName(role: string, locale: LocaleCode = "zh-CN"): string {
  return dicts[locale][`role.${role}`] ?? role;
}

export function pauseCauseText(cause: any, locale: LocaleCode = "zh-CN"): string {
  if (!cause) return locale === "zh-CN" ? "已暂停（你拥有桌面控制权）" : "Paused (you have control)";
  const zh: Record<string, string> = {
    operator: "已由你手动暂停",
    physical_takeover: "检测到你的物理键鼠输入，已立即暂停并交还控制权",
    external_input: "检测到外部输入事件，已按安全策略暂停",
    monitor_lost: "物理输入监听暂时断开，已安全暂停",
    no_progress: "任务长时间未取得进展，已自动暂停",
    focus_changed: "窗口焦点发生变化，当前步骤已取消确认",
    display_changed: "显示器画面发生变化，当前步骤已取消确认",
    target_changed: "目标位置发生变化，当前步骤已取消确认",
    evidence_unavailable: "无法获取确认所需证据，已安全暂停",
    expired: "本地确认等待超时，动作已自动取消",
    withdrawn: "待确认操作已被撤回",
    authority_lost: "控制权已失效，已暂停",
    entry_blocked: "入口条件受限，已阻止执行",
  };
  const enMap: Record<string, string> = {
    operator: "Paused by you",
    physical_takeover: "Physical input detected; control returned to you",
    external_input: "External input detected; paused by policy",
    monitor_lost: "Physical input monitor disconnected",
    no_progress: "No progress for a while; auto-paused",
  };
  if (typeof cause === "string") {
    return (locale === "zh-CN" ? zh[cause] : enMap[cause]) ?? (locale === "zh-CN" ? zh.operator : enMap.operator);
  }
  if (typeof cause === "object" && cause.review) {
    const k = String(cause.review);
    return zh[k] ?? k;
  }
  return locale === "zh-CN" ? "已暂停" : "Paused";
}

const IPC_CODE_ZH: Record<string, string> = {
  busy: "桌面控制权正被其他会话或客户端占用，请稍候再试。",
  blocked: "会话当前处于暂停或受限状态，请先恢复会话或重置会话。",
  invalid_request: "请求参数无效，请检查输入内容。",
  invalid_data: "配置或数据格式无效，请检查配置项。",
  control_unavailable: "本地控制服务暂不可用，请尝试重启守护进程。",
  not_found: "未找到请求的目标或配置项。",
  revision_conflict: "数据已被其他操作更新，请刷新后重试。",
  io_error: "本地文件读写失败，请检查目录权限和磁盘空间。",
  not_connected: "未连接到 DeskDive 守护进程，请先启动守护进程。",
  timeout: "操作超时：后台未在预期时间内响应。",
  muted: "麦克风已静音，无法提交语音指令。",
  empty_prompt: "指令内容不能为空。",
  brain_disabled: "尚未配置主模型（Brain），请先在「模型与路由」页面绑定主模型。",
  session_busy: "当前有任务正在执行，请等待完成或先点击「停止」。",
  command_aborted: "指令执行被中断。",
  local_mode_change_required: "降低安全限制需要在本地写入配置并重启守护进程。",
  settings_unavailable: "无法写入配置文件，请检查配置文件权限。",
  history_unavailable: "无法读取历史记录。",
  history_not_found: "未找到可回放的空间操作轨迹。",
  replay_unavailable: "当前环境不支持轨迹回放。",
  memory_unavailable: "无法读写记忆文件。",
  unavailable: "该功能在当前守护进程中不可用（可能未配置录屏或音频设备）。",
  no_ffmpeg: "未检测到 ffmpeg，无法录制视频，请先安装 ffmpeg。",
  disk_full: "录屏已达到设定的磁盘容量上限。",
  not_active: "当前没有在进行的录屏任务。",
  already_active: "录屏已经在进行中。",
  permission_denied: "权限不足，请在系统设置中授予录屏与辅助功能权限。",
  console_unavailable: "无法启动控制台或图形界面。",
  daemon_start_failed: "守护进程启动失败，请查看「诊断与日志」中的日志详情。",
};

export function friendlyError(err: any, locale: LocaleCode = "zh-CN"): string {
  const code = err?.code ? String(err.code) : "";
  const raw = err?.message ? String(err.message) : typeof err === "string" ? err : String(err ?? "");
  if (locale === "zh-CN") {
    if (code && IPC_CODE_ZH[code]) {
      if (code === "not_connected" && raw.includes("（")) return raw;
      if (code === "daemon_start_failed" && raw.length > 20) return raw;
      return IPC_CODE_ZH[code];
    }
    const lower = raw.toLowerCase();
    if (lower.includes("missing environment variable") || lower.includes("missing_env") || code === "missing_env") {
      return "该供应商尚未配置 API 密钥，请到「模型与路由」编辑该供应商或直接为其填入 API 密钥。";
    }
    if (lower.includes("expected a credential reference") || lower.includes("single-line credential")) {
      return "API 密钥格式无效：请填入单行密钥字符串，不要包含换行或引号。";
    }
    if (lower.includes("os error 10061") || lower.includes("cannot find the file") || lower.includes("找不到指定的文件") || lower.includes("all pipe instances are busy")) {
      return "未连接到守护进程，请先点击右上角「启动守护进程」。";
    }
    if (lower.includes("timed out") || lower.includes("timeout")) {
      return "请求超时：后台响应时间过长，可在「诊断与日志」查看守护进程状态。";
    }
  }
  return raw || (locale === "zh-CN" ? "发生未知错误" : "Unknown error");
}

export function outcomeLabel(outcome: string | undefined, locale: LocaleCode = "zh-CN"): { text: string; tone: string } {
  const zh: Record<string, [string, string]> = {
    completed: ["已完成", "green"],
    planned: ["已生成计划", "blue"],
    applied_unverified: ["已执行（未验证）", "amber"],
    cancelled: ["已取消", "muted"],
    failed: ["执行失败", "red"],
    stopped: ["已停止", "muted"],
  };
  const enMap: Record<string, [string, string]> = {
    completed: ["Completed", "green"],
    planned: ["Planned", "blue"],
    applied_unverified: ["Applied (unverified)", "amber"],
    cancelled: ["Cancelled", "muted"],
    failed: ["Failed", "red"],
    stopped: ["Stopped", "muted"],
  };
  const [text, tone] = (locale === "zh-CN" ? zh[outcome ?? ""] : enMap[outcome ?? ""]) ?? [outcome ?? "", "muted"];
  return { text, tone };
}

interface I18nCtxValue {
  locale: LocaleCode;
  setLocale: (l: LocaleCode) => void;
  t: (key: string) => string;
}

const I18nCtx = createContext<I18nCtxValue>({
  locale: "zh-CN",
  setLocale: () => {},
  t: (k) => zhCN[k] ?? k,
});

export function I18nProvider({
  children,
  initialLocale,
}: {
  children: React.ReactNode;
  initialLocale?: LocaleCode;
}) {
  const [locale, setLocale] = useState<LocaleCode>(() => {
    const saved = localStorage.getItem("deskdive.gui.locale") as LocaleCode | null;
    return saved === "en" || saved === "zh-CN" ? saved : initialLocale ?? "zh-CN";
  });
  const value = useMemo<I18nCtxValue>(
    () => ({
      locale,
      setLocale: (l) => {
        setLocale(l);
        localStorage.setItem("deskdive.gui.locale", l);
      },
      t: (key) => dicts[locale][key] ?? zhCN[key] ?? key,
    }),
    [locale]
  );
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n() {
  return useContext(I18nCtx);
}
