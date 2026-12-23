export type LocaleCode = "zh-CN" | "en";

export type ExecutionModeTag =
  | "standard"
  | "step_confirm"
  | "dry_run"
  | "guide";

export type PacingTag = "calm" | "standard" | "fast";
export type SessionStateTag =
  | "ready"
  | "listening"
  | "running"
  | "paused"
  | "editing"
  | "reviewing"
  | "terminated";

export type HudStyleTag = "pill" | "companion" | "tray-only";
export type HudAnchorTag =
  | "top-left"
  | "top-right"
  | "middle-left"
  | "middle-right"
  | "bottom-left"
  | "bottom-right";

export interface RuntimeSettings {
  revision: number;
  mode: ExecutionModeTag;
  pacing: PacingTag;
  motion_trail: boolean;
  skin: string;
  locale: string;
  hud_anchor: HudAnchorTag;
  hud_style: HudStyleTag;
  muted: boolean;
}

export interface ControlStatus {
  state: SessionStateTag;
  session_id: string;
  generation_id: number;
  scene_revision: number;
  observation_id: number | null;
  next_seq: number;
  review_id: number | null;
  execution_epoch?: number;
  grant_owner?: string | null;
  pause_cause?: any;
}

export interface RecordingStatus {
  state:
    | "idle"
    | "recording"
    | "protected_paused"
    | "stopping"
    | "unavailable"
    | "failed";
  elapsed_secs?: number;
  output_dir?: string;
  last_file?: string;
  has_audio: boolean;
  include_hud: boolean;
  encoder?: string;
  error_code?: string;
  error_detail?: string;
}

export interface DaemonStatus {
  session: ControlStatus;
  still_export?: string | null;
  grant_owner: string | null;
  settings: RuntimeSettings;
  active_route: string | null;
  active_jobs: number;
  permission_pending: boolean;
  instance: { pid: number; nonce: string; protocol_version: number } | null;
  recording: RecordingStatus;
  watch?: any;
  voice_device?: any;
}

export interface SessionEventEntry {
  seq: number;
  timestamp_ms: number;
  kind: "state" | "text" | "error";
  text: string;
}

export interface SessionEventPage {
  entries: SessionEventEntry[];
  next_cursor: number;
  latest_seq: number;
}

export interface RoleRouteNamed {
  provider?: string;
}
export type RoleRoute = string | { provider: string; model: string };

export interface ProviderConfig {
  kind: string;
  http_headers?: Record<string, string>;
  transcription_language?: string | null;
  protocol?: string | null;
  region?: "beijing" | "singapore" | null;
  workspace_id?: string | null;
  endpoint?: string | null;
  model?: string | null;
  api_key_env?: string | null;
  credential_name?: string | null;
  thinking?: boolean | null;
  reasoning_effort?: string | null;
  vision_max_edge?: number | null;
  vision_detail?: string | null;
  cache?: any;
  timeout_secs?: number | null;
}

export interface AppConfig {
  version: number | null;
  providers: Record<string, ProviderConfig>;
  routing: {
    speech: RoleRoute;
    brain: RoleRoute;
    decide: RoleRoute;
    motor: RoleRoute;
    verify: RoleRoute;
  };
  control: {
    execution_mode: ExecutionModeTag;
    pacing: PacingTag;
    interrupt_on_external_input: boolean;
    unknown_text_focus: "block" | "confirm";
    conversational_pointing: boolean;
    wayland_monitor: boolean;
    wayland_restore_token: boolean;
    wayland_input: boolean;
    wake_enabled: boolean;
    wake_words: string[];
    early_asr_ms: number;
    min_silence_ms: number;
    min_speech_ms: number;
    max_session_micro_usd: number | null;
    model_timeout_secs: number | null;
    monitor_id: string | null;
    verify_roi: any;
    action_block_enabled: boolean;
    x11_repeat_key_gap_ms?: number | null;
    speech_eot?: any;
  };
  ui: {
    share_annotations: boolean;
    locale: string | null;
    hud_scale: number | null;
    skin: string;
    motion_trail: boolean;
    hud_anchor: HudAnchorTag;
    hud_style: HudStyleTag;
    onboarding_completed: boolean;
  };
  memory: { profile: string; [k: string]: any };
  recording: {
    output_dir: string | null;
    include_hud: boolean;
    max_disk_mb: number | null;
  };
  screenshots: { dir: string | null };
  watch: {
    enabled: boolean;
    interval_ms: number;
    allow_remote: boolean;
    max_calls: number | null;
    condition: string | null;
  };
  uplinks: Record<string, any>;
}

export interface ConfigBundle {
  exists: boolean;
  path: string;
  config: AppConfig | null;
  rawToml: string;
  error: string | null;
}

export interface MonitorInfo {
  id: string;
  bounds: { x: number; y: number; width: number; height: number };
  scale_factor: number;
  primary: boolean;
}

export interface WindowInfo {
  id: string;
  title: string;
  app?: string | null;
  bounds?: { x: number; y: number; width: number; height: number } | null;
}

export interface ScreenPreview {
  dataUrl: string;
  observationId: number;
  bounds: { x: number; y: number; width: number; height: number };
  monitors: MonitorInfo[];
  activeWindow: WindowInfo | null;
  pointer: { point: { x: number; y: number } } | null;
}

export interface SystemInfo {
  version: string;
  os: string;
  arch: string;
  configDir: string;
  configPath: string;
  runDir: string;
  telemetryDir: string;
  recordingsDir: string;
  daemonBin: string;
  daemonBinExists: boolean;
  guiBin: string;
  systemLocale: string;
  userName: string;
}

export interface ProbeResult {
  status: "ok" | "auth_required" | "failed";
  latency_ms?: number | null;
  stage: string;
  http_status?: number | null;
}

export interface UsageSummary {
  records: number;
  input_tokens: number;
  text_input_tokens: number;
  image_input_tokens: number;
  audio_input_tokens: number;
  cached_tokens: number;
  output_tokens: number;
  images_sent: number;
  frames_skipped: number;
  decider_calls_saved: number;
  bytes_avoided: number;
  known_micro_usd: number;
  has_unknown_pricing: boolean;
  by_route: Array<{
    role: string;
    provider: string;
    model: string;
    input_tokens: number;
    cached_tokens: number;
    output_tokens: number;
    known_micro_usd: number;
    has_unknown_pricing: boolean;
  }>;
}

export interface UsageResponse {
  summary: UsageSummary;
  daily: Array<{
    date: string;
    tokens: number;
    inputTokens: number;
    outputTokens: number;
    microUsd: number;
    records: number;
  }>;
}

export interface HistoryStep {
  version: number;
  action:
    | "move"
    | "click"
    | "drag"
    | "scroll"
    | "key"
    | "text"
    | "wait"
    | "inspect"
    | "launch"
    | "focus";
  descriptor:
    | string
    | { point: [number, number] | number[] }
    | { vector: { from: number[]; to: number[] } };
  display_ref: number;
  offset_ms: number;
  disposition:
    | "planned"
    | "executed"
    | "verified"
    | "applied_unverified"
    | "blocked"
    | "cancelled"
    | "failed";
  confirmed: boolean;
  dry_run: boolean;
}

export interface HistoryRecord {
  timestamp_ms: number;
  session_id: string;
  generation_id: number;
  turn_id: number;
  state: SessionStateTag;
  elapsed_ms: number;
  steps?: { steps?: never } | any;
}

export interface MemoryInfo {
  profile: string;
  revision: number;
  entries: string[];
  online: boolean;
}

export interface ConnectHostStatus {
  host: string;
  name: string;
  description: string;
  configPath: string;
  configExists: boolean;
  registered: boolean;
}
