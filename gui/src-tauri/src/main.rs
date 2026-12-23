#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::Engine;
use deskdive::{
    config::{
        AppConfig, MemoryRevision, MemoryStore, ModelEdit, ProviderConfig, RoleRoute,
        persist::{save_model_edit, save_runtime_settings_patch},
    },
    daemon::{DaemonIpc, DaemonStatus, IpcRequest, IpcResponse, LocalIpcClient, RuntimeSettingsPatch},
    desktop::CaptureRequest,
    control::ExecutionMode,
    i18n::Locale,
    telemetry::JsonlLedger,
};
use serde::Serialize;
use serde_json::{Value, json};
use std::{
    collections::{BTreeMap, VecDeque},
    io::{self, BufRead, Write},
    path::{Path, PathBuf},
    sync::OnceLock,
    time::Duration,
};
use tauri::Manager;

static CONFIG_OVERRIDE: OnceLock<Option<PathBuf>> = OnceLock::new();

#[derive(Debug, Serialize)]
pub struct GuiError {
    pub code: String,
    pub message: String,
}

impl GuiError {
    fn new(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
        }
    }
    fn config(msg: impl std::fmt::Display) -> Self {
        Self::new("config", msg.to_string())
    }
}

impl From<io::Error> for GuiError {
    fn from(e: io::Error) -> Self {
        let code = match e.kind() {
            io::ErrorKind::NotFound | io::ErrorKind::ConnectionRefused => "not_connected",
            io::ErrorKind::TimedOut => "timeout",
            io::ErrorKind::AlreadyExists => "already_exists",
            io::ErrorKind::InvalidData | io::ErrorKind::InvalidInput => "invalid_data",
            _ => "io_error",
        };
        Self::new(code, localize_io_error(code, &e.to_string()))
    }
}

fn localize_io_error(code: &str, raw: &str) -> String {
    match code {
        "not_connected" => format!("未连接到 DeskDive 守护进程，请先启动守护进程。（{raw}）"),
        "timeout" => "操作超时：后台未在预期时间内响应，可在「诊断与日志」中查看守护进程日志。".into(),
        "already_exists" => "数据已被修改或同名项已存在，请刷新后重试。".into(),
        _ => raw.to_owned(),
    }
}

impl From<serde_json::Error> for GuiError {
    fn from(e: serde_json::Error) -> Self {
        Self::new("serde", format!("JSON 序列化/反序列化失败：{e}"))
    }
}

impl From<deskdive::models::ModelError> for GuiError {
    fn from(e: deskdive::models::ModelError) -> Self {
        Self::new("model", e.to_string())
    }
}

fn config_root() -> Result<PathBuf, GuiError> {
    deskdive::config::default_config_dir()
        .ok_or_else(|| GuiError::new("config", "无法确定用户主目录（HOME / USERPROFILE）。"))
}

fn config_path() -> PathBuf {
    if let Some(Some(p)) = CONFIG_OVERRIDE.get() {
        return p.clone();
    }
    config_root()
        .map(|r| r.join("deskdive.toml"))
        .unwrap_or_else(|_| PathBuf::from("deskdive.toml"))
}

fn find_deskdive_bin() -> PathBuf {
    if let Some(bin) = std::env::var_os("DESKDIVE_BIN").map(PathBuf::from)
        && bin.is_file()
    {
        return bin;
    }
    let exe_name = format!("deskdive{}", std::env::consts::EXE_SUFFIX);
    if let Ok(cur) = std::env::current_exe()
        && let Some(dir) = cur.parent()
    {
        let sibling = dir.join(&exe_name);
        if sibling.is_file() {
            return sibling;
        }
    }
    PathBuf::from(exe_name)
}

fn run_sync_command(
    mut cmd: std::process::Command,
    stdin_data: Option<String>,
) -> io::Result<(bool, i32, String, String)> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd.stdin(if stdin_data.is_some() {
        std::process::Stdio::piped()
    } else {
        std::process::Stdio::null()
    })
    .stdout(std::process::Stdio::piped())
    .stderr(std::process::Stdio::piped());

    let mut child = cmd.spawn()?;
    if let Some(data) = stdin_data
        && let Some(mut stdin) = child.stdin.take()
    {
        stdin.write_all(data.as_bytes())?;
    }
    let output = child.wait_with_output()?;
    let code = output.status.code().unwrap_or(-1);
    Ok((
        output.status.success(),
        code,
        String::from_utf8_lossy(&output.stdout).to_string(),
        String::from_utf8_lossy(&output.stderr).to_string(),
    ))
}

async fn run_cli(args: &[&str], timeout_secs: u64) -> Result<(bool, i32, String, String), GuiError> {
    run_cli_stdin(args, None, timeout_secs).await
}

async fn run_cli_stdin(
    args: &[&str],
    stdin_data: Option<String>,
    timeout_secs: u64,
) -> Result<(bool, i32, String, String), GuiError> {
    let bin = find_deskdive_bin();
    let mut args_owned: Vec<String> = Vec::new();
    if let Some(Some(cfg)) = CONFIG_OVERRIDE.get() {
        args_owned.push("--config".into());
        args_owned.push(cfg.to_string_lossy().to_string());
    }
    args_owned.extend(args.iter().map(|s| s.to_string()));
    let task = tokio::task::spawn_blocking(move || -> io::Result<(bool, i32, String, String)> {
        let mut cmd = std::process::Command::new(&bin);
        cmd.arg("--json").arg("--locale").arg("zh-CN");
        cmd.args(&args_owned);
        run_sync_command(cmd, stdin_data)
    });
    tokio::time::timeout(Duration::from_secs(timeout_secs), task)
        .await
        .map_err(|_| GuiError::new("timeout", "后台命令执行超时，请稍后重试。"))?
        .map_err(|e| GuiError::new("task", format!("后台任务异常终止：{e}")))?
        .map_err(GuiError::from)
}

fn parse_json_output(stdout: &str) -> Option<Value> {
    let trimmed = stdout.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Ok(v) = serde_json::from_str::<Value>(trimmed) {
        return Some(v);
    }
    // Fallback: locate first JSON object/array in mixed output.
    for (idx, ch) in trimmed.char_indices() {
        if ch == '{' || ch == '[' {
            if let Ok(v) = serde_json::from_str::<Value>(&trimmed[idx..]) {
                return Some(v);
            }
        }
    }
    None
}

fn ipc_client(timeout_secs: u64) -> LocalIpcClient {
    LocalIpcClient::connect_default().with_timeout(Duration::from_secs(timeout_secs))
}

async fn ipc_request(request: IpcRequest, timeout_secs: u64) -> Result<IpcResponse, GuiError> {
    ipc_client(timeout_secs)
        .request(request)
        .await
        .map_err(GuiError::from)
}

fn unwrap_response(resp: IpcResponse) -> Result<Value, GuiError> {
    match resp {
        IpcResponse::Error { code, message } => Err(GuiError::new(code, message)),
        IpcResponse::Busy { owner } => Err(GuiError::new(
            "busy",
            format!("桌面控制权正被占用（{owner:?}），请稍后重试。"),
        )),
        other => serde_json::to_value(other).map_err(GuiError::from),
    }
}

fn parse_mode(s: &str) -> Result<ExecutionMode, GuiError> {
    serde_json::from_value(Value::String(s.to_owned()))
        .map_err(|_| GuiError::config(format!("未知的执行模式：{s}")))
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NormalizedMemory {
    pub profile: String,
    pub revision: u64,
    pub entries: Vec<String>,
    pub online: bool,
}

fn normalize_ipc_memory(v: Value, online: bool) -> Result<NormalizedMemory, GuiError> {
    let obj = v.get("memory").cloned().unwrap_or(v);
    Ok(NormalizedMemory {
        profile: obj.get("profile").and_then(Value::as_str).unwrap_or("default").to_owned(),
        revision: obj.get("revision").and_then(Value::as_u64).unwrap_or(0),
        entries: obj
            .get("entries")
            .and_then(Value::as_array)
            .map(|arr| arr.iter().filter_map(Value::as_str).map(str::to_owned).collect())
            .unwrap_or_default(),
        online,
    })
}

fn local_memory_store() -> Result<MemoryStore, GuiError> {
    let root = config_root()?;
    let path = config_path();
    let profile = if path.exists() {
        AppConfig::from_file(&path)
            .map(|c| c.memory.profile)
            .unwrap_or_default()
    } else {
        Default::default()
    };
    MemoryStore::new(&root, &profile).map_err(GuiError::from)
}

fn snapshot_to_memory(snap: deskdive::config::MemorySnapshot, online: bool) -> NormalizedMemory {
    NormalizedMemory {
        profile: snap.profile.as_str().to_owned(),
        revision: snap.revision.0,
        entries: snap.text.lines().map(str::to_owned).collect(),
        online,
    }
}

fn write_new_toml_preserving(path: &Path, output: String) -> Result<(), GuiError> {
    // Validate before writing anything to disk.
    let app = AppConfig::from_toml_str(&output).map_err(GuiError::config)?;
    app.validate().map_err(GuiError::config)?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    if path.exists() {
        let _ = std::fs::copy(path, path.with_extension("toml.bak"));
    }
    let tmp = path.with_extension(format!("toml.{}.tmp", uuid::Uuid::new_v4()));
    std::fs::write(&tmp, output.as_bytes())?;
    std::fs::rename(&tmp, path)?;
    Ok(())
}

fn civil_date_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { y + 1 } else { y }, m as u32, d as u32)
}

// ===================== System & Daemon =====================

#[tauri::command]
fn get_system_info() -> Value {
    let root = config_root().unwrap_or_default();
    let daemon_bin = find_deskdive_bin();
    let gui_bin = std::env::current_exe().unwrap_or_default();
    json!({
        "version": env!("CARGO_PKG_VERSION"),
        "os": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "configDir": root,
        "configPath": config_path(),
        "runDir": root.join("run"),
        "telemetryDir": root.join("telemetry"),
        "recordingsDir": root.join("recordings"),
        "daemonBin": daemon_bin,
        "daemonBinExists": daemon_bin.is_file(),
        "guiBin": gui_bin,
        "systemLocale": Locale::detect_system().tag(),
        "userName": std::env::var("USERNAME").or_else(|_| std::env::var("USER")).unwrap_or_default(),
    })
}

#[tauri::command]
async fn get_status() -> Result<DaemonStatus, GuiError> {
    match ipc_request(IpcRequest::StatusCurrent, 4).await? {
        IpcResponse::Status(status) => Ok(status),
        other => {
            let v = unwrap_response(other)?;
            serde_json::from_value(v).map_err(GuiError::from)
        }
    }
}

#[tauri::command]
async fn daemon_start() -> Result<Value, GuiError> {
    let (ok, code, stdout, stderr) = run_cli(&["daemon", "start"], 80).await?;
    let data = parse_json_output(&stdout);
    if ok {
        return Ok(data.unwrap_or_else(|| json!({ "started": true })));
    }
    let detail = data
        .as_ref()
        .and_then(|v| v.get("detail").and_then(Value::as_str))
        .unwrap_or("")
        .to_owned();
    let msg = if detail.is_empty() {
        let s = stderr.trim();
        if s.is_empty() {
            format!("守护进程启动失败（退出码 {code}）。常见原因：已有其他实例占用桌面控制权，或配置格式错误。")
        } else {
            format!("守护进程启动失败：{}", s.lines().last().unwrap_or(s))
        }
    } else {
        format!("守护进程启动失败：{detail}")
    };
    Err(GuiError::new("daemon_start_failed", msg))
}

#[tauri::command]
async fn daemon_stop() -> Result<Value, GuiError> {
    match ipc_request(IpcRequest::Shutdown, 4).await {
        Ok(_) => {}
        Err(_) => {
            let _ = run_cli(&["daemon", "stop"], 15).await?;
        }
    }
    // Wait for pipe release.
    for _ in 0..32 {
        if ipc_request(IpcRequest::StatusCurrent, 1).await.is_err() {
            return Ok(json!({ "stopped": true }));
        }
        tokio::time::sleep(Duration::from_millis(150)).await;
    }
    Ok(json!({ "stopped": true, "pendingExit": true }))
}

#[tauri::command]
async fn daemon_restart() -> Result<Value, GuiError> {
    let _ = daemon_stop().await;
    daemon_start().await
}

#[tauri::command]
async fn daemon_logs() -> Result<Vec<String>, GuiError> {
    tokio::task::spawn_blocking(|| -> io::Result<Vec<String>> {
        let log_path = config_root()
            .map_err(|e| io::Error::other(e.message))?
            .join("run")
            .join("daemon.log");
        let file = match std::fs::File::open(log_path) {
            Ok(f) => f,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) => return Err(e),
        };
        let mut lines: VecDeque<String> = VecDeque::new();
        for line in io::BufReader::new(file).lines() {
            let line = line?;
            if lines.len() >= 200 {
                lines.pop_front();
            }
            lines.push_back(line);
        }
        Ok(lines.into_iter().collect())
    })
    .await
    .map_err(|e| GuiError::new("task", e.to_string()))?
    .map_err(GuiError::from)
}

// ===================== Session & Control =====================

#[tauri::command]
async fn send_prompt(text: String) -> Result<Value, GuiError> {
    if text.trim().is_empty() {
        return Err(GuiError::new("empty_prompt", "指令内容不能为空。"));
    }
    let resp = ipc_request(IpcRequest::Prompt { text }, 300).await?;
    unwrap_response(resp)
}

#[tauri::command]
async fn get_session_events(after_seq: u64, limit: Option<usize>) -> Result<Value, GuiError> {
    match ipc_request(
        IpcRequest::SessionEvents {
            after_seq,
            limit: limit.or(Some(200)),
        },
        5,
    )
    .await?
    {
        IpcResponse::SessionEvents(page) => Ok(serde_json::to_value(page).map_err(GuiError::from)?),
        other => unwrap_response(other),
    }
}

#[tauri::command]
async fn session_control(action: String) -> Result<Value, GuiError> {
    let req = match action.as_str() {
        "pause" => IpcRequest::Pause,
        "resume" => IpcRequest::Resume,
        "stop" => IpcRequest::Stop,
        "reset" => IpcRequest::ResetSession,
        _ => return Err(GuiError::config(format!("未知的会话操作：{action}"))),
    };
    let resp = ipc_request(req, 20).await?;
    unwrap_response(resp)
}

#[tauri::command]
async fn update_runtime_settings(patch: Value) -> Result<Value, GuiError> {
    let patch: RuntimeSettingsPatch =
        serde_json::from_value(patch).map_err(|e| GuiError::config(format!("设置参数格式无效：{e}")))?;
    let resp = ipc_request(IpcRequest::UpdateSettings(patch), 20).await?;
    unwrap_response(resp)
}

#[tauri::command]
async fn set_mode_local(mode: String) -> Result<Value, GuiError> {
    let parsed = parse_mode(&mode)?;
    let path = config_path();
    tokio::task::spawn_blocking(move || {
        save_runtime_settings_patch(
            &path,
            &RuntimeSettingsPatch {
                mode: Some(parsed),
                ..Default::default()
            },
        )
    })
    .await
    .map_err(|e| GuiError::new("task", e.to_string()))?
    .map_err(|e| GuiError::config(format!("写入执行模式失败：{e}")))?;
    Ok(json!({ "saved": true }))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenPreview {
    pub data_url: String,
    pub observation_id: u64,
    pub bounds: Value,
    pub monitors: Value,
    pub active_window: Option<Value>,
    pub pointer: Option<Value>,
}

#[tauri::command]
async fn observe_screen(
    monitor_id: Option<String>,
    max_edge: Option<u32>,
) -> Result<ScreenPreview, GuiError> {
    let req = CaptureRequest {
        monitor_id,
        max_size: max_edge.map(|edge| (edge, edge)),
    };
    match ipc_request(IpcRequest::Observe(req), 20).await? {
        IpcResponse::Observation {
            observation_id,
            bounds,
            image,
            monitors,
            active_window,
            pointer,
        } => {
            let b64 = base64::engine::general_purpose::STANDARD.encode(&image);
            Ok(ScreenPreview {
                data_url: format!("data:image/jpeg;base64,{b64}"),
                observation_id,
                bounds: serde_json::to_value(bounds).map_err(GuiError::from)?,
                monitors: serde_json::to_value(monitors).map_err(GuiError::from)?,
                active_window: active_window
                    .map(serde_json::to_value)
                    .transpose()
                    .map_err(GuiError::from)?,
                pointer: pointer
                    .map(serde_json::to_value)
                    .transpose()
                    .map_err(GuiError::from)?,
            })
        }
        other => Err(GuiError::new(
            "unexpected_response",
            format!("截屏返回了非预期的响应：{other:?}"),
        )),
    }
}

// ===================== Config & Providers =====================

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConfigBundle {
    pub exists: bool,
    pub path: String,
    pub config: Option<Value>,
    pub raw_toml: String,
    pub error: Option<String>,
}

fn read_config_bundle() -> Result<ConfigBundle, GuiError> {
    let path = config_path();
    let display = path.to_string_lossy().to_string();
    match std::fs::read_to_string(&path) {
        Ok(raw) => match AppConfig::from_toml_str(&raw) {
            Ok(app) => {
                let val = serde_json::to_value(&app).map_err(GuiError::from)?;
                Ok(ConfigBundle {
                    exists: true,
                    path: display,
                    config: Some(val),
                    raw_toml: raw,
                    error: None,
                })
            }
            Err(e) => Ok(ConfigBundle {
                exists: true,
                path: display,
                config: None,
                raw_toml: raw,
                error: Some(e.to_string()),
            }),
        },
        Err(e) if e.kind() == io::ErrorKind::NotFound => {
            let mut app = AppConfig::default();
            app.ui.locale = Some("zh-CN".into());
            let val = serde_json::to_value(&app).map_err(GuiError::from)?;
            Ok(ConfigBundle {
                exists: false,
                path: display,
                config: Some(val),
                raw_toml: String::new(),
                error: None,
            })
        }
        Err(e) => Err(GuiError::from(e)),
    }
}

#[tauri::command]
async fn get_config() -> Result<ConfigBundle, GuiError> {
    tokio::task::spawn_blocking(read_config_bundle)
        .await
        .map_err(|e| GuiError::new("task", e.to_string()))?
}

#[tauri::command]
async fn save_config_raw(raw_toml: String) -> Result<ConfigBundle, GuiError> {
    let path = config_path();
    tokio::task::spawn_blocking(move || -> Result<(), GuiError> {
        let app = AppConfig::from_toml_str(&raw_toml).map_err(GuiError::config)?;
        app.validate().map_err(GuiError::config)?;
        write_new_toml_preserving(&path, raw_toml)
    })
    .await
    .map_err(|e| GuiError::new("task", e.to_string()))??;
    get_config().await
}

fn toml_value_from_json(v: &Value) -> Option<toml_edit::Value> {
    use toml_edit::Value as TV;
    match v {
        Value::Null => None,
        Value::Bool(b) => Some(TV::from(*b)),
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                Some(TV::from(i))
            } else if let Some(u) = n.as_u64() {
                Some(TV::from(u as i64))
            } else {
                n.as_f64().map(TV::from)
            }
        }
        Value::String(s) => Some(TV::from(s.as_str())),
        Value::Array(arr) => {
            let mut a = toml_edit::Array::new();
            for item in arr {
                if let Some(v) = toml_value_from_json(item) {
                    a.push(v);
                }
            }
            Some(TV::Array(a))
        }
        Value::Object(_) => None,
    }
}

#[tauri::command]
async fn update_config_values(updates: BTreeMap<String, Value>) -> Result<ConfigBundle, GuiError> {
    let path = config_path();
    tokio::task::spawn_blocking(move || -> Result<(), GuiError> {
        let raw = match std::fs::read_to_string(&path) {
            Ok(s) => s,
            Err(e) if e.kind() == io::ErrorKind::NotFound => {
                let mut cfg = AppConfig::default();
                cfg.ui.locale = Some("zh-CN".into());
                toml::to_string(&cfg).map_err(GuiError::config)?
            }
            Err(e) => return Err(GuiError::from(e)),
        };
        let mut doc = raw
            .parse::<toml_edit::DocumentMut>()
            .map_err(|e| GuiError::config(format!("TOML 解析失败：{e}")))?;
        for (key, val) in &updates {
            let Some((section, field)) = key.split_once('.') else {
                return Err(GuiError::config(format!("无效的键名：{key}")));
            };
            if key.matches('.').count() != 1 {
                return Err(GuiError::config(format!("仅支持一级配置键：{key}")));
            }
            if val.is_null() {
                if let Some(tbl) = doc.get_mut(section).and_then(|i| i.as_table_like_mut()) {
                    tbl.remove(field);
                }
            } else {
                let tv = toml_value_from_json(val)
                    .ok_or_else(|| GuiError::config(format!("不支持的值类型：{key}")))?;
                if !doc.contains_key(section) {
                    doc[section] = toml_edit::Item::Table(toml_edit::Table::new());
                }
                let tbl = doc[section]
                    .as_table_like_mut()
                    .ok_or_else(|| GuiError::config(format!("配置节不是表：{section}")))?;
                tbl.insert(field, toml_edit::Item::Value(tv));
            }
        }
        write_new_toml_preserving(&path, doc.to_string())
    })
    .await
    .map_err(|e| GuiError::new("task", e.to_string()))??;
    get_config().await
}

/// Deterministic private slot name for a provider's own API key.
/// Stored inside the owner-only env file, never exposed to the user as an env var.
fn provider_key_slot(name: &str) -> String {
    let mut body: String = name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c.to_ascii_uppercase() } else { '_' })
        .collect();
    body = body.trim_matches('_').to_owned();
    if body.is_empty() || body.starts_with(|c: char| c.is_ascii_digit()) {
        body = format!("P_{body}");
    }
    body.truncate(40);
    format!("DESKDIVE_KEY_{body}")
}

fn existing_private_slot(p: &ProviderConfig) -> Option<String> {
    p.credential_name
        .clone()
        .filter(|s| s.starts_with("DESKDIVE_KEY_"))
        .or_else(|| {
            p.api_key_env
                .clone()
                .filter(|s| s.starts_with("DESKDIVE_KEY_"))
        })
}

fn is_local_keyless_default(p: &ProviderConfig) -> bool {
    if p.kind.trim() == "ollama" {
        return true;
    }
    p.kind.trim() == "openai-compat"
        && p.endpoint
            .as_deref()
            .is_some_and(|e| e.contains("127.0.0.1") || e.contains("localhost"))
}

async fn write_private_secret(slot: &str, value: &str) -> Result<(), GuiError> {
    let (ok, code, stdout, stderr) = run_cli_stdin(
        &["credential", "set", slot, "--stdin"],
        Some(format!("{value}\n")),
        30,
    )
    .await?;
    if !ok {
        return Err(GuiError::new(
            "credential_error",
            format!("API 密钥写入私有文件失败（{code}）：{} {}", stdout.trim(), stderr.trim()),
        ));
    }
    Ok(())
}

async fn remove_private_secret(slot: &str) -> Result<(), GuiError> {
    let (ok, code, stdout, stderr) = run_cli(&["credential", "remove", slot], 20).await?;
    if !ok {
        return Err(GuiError::new(
            "credential_error",
            format!("API 密钥清除失败（{code}）：{} {}", stdout.trim(), stderr.trim()),
        ));
    }
    Ok(())
}

#[tauri::command]
async fn save_provider(
    name: String,
    original_name: Option<String>,
    provider: Value,
    api_key: Option<String>,
    clear_api_key: Option<bool>,
) -> Result<Value, GuiError> {
    let mut provider: ProviderConfig = serde_json::from_value(provider)
        .map_err(|e| GuiError::config(format!("模型供应商参数格式无效：{e}")))?;
    let path = config_path();
    let old_provider = if path.exists() {
        AppConfig::from_file(&path).ok().and_then(|app| {
            original_name
                .as_deref()
                .and_then(|orig| app.providers.get(orig).cloned())
        })
    } else {
        None
    };

    // Keep existing slot on edits (stable across renames); fresh slot per provider name on create.
    let slot = old_provider
        .as_ref()
        .and_then(existing_private_slot)
        .unwrap_or_else(|| provider_key_slot(&name));

    let clearing = clear_api_key.unwrap_or(false);
    let new_key = api_key.map(|k| k.trim().to_owned()).filter(|k| !k.is_empty());

    if clearing {
        remove_private_secret(&slot).await?;
    } else if let Some(key) = new_key.as_deref() {
        write_private_secret(&slot, key).await?;
    }

    let has_stored_key = if clearing {
        false
    } else if new_key.is_some() {
        true
    } else {
        list_credentials().await.map(|list| list.contains(&slot)).unwrap_or(false)
    };

    if new_key.is_some() || clearing {
        if is_local_keyless_default(&provider) && !has_stored_key {
            provider.credential_name = None;
            provider.api_key_env = None;
        } else {
            provider.credential_name = Some(slot.clone());
            provider.api_key_env = Some(slot.clone());
        }
    } else {
        // Editing without touching the key: preserve old explicit credential binding if present.
        if let Some(old) = &old_provider {
            if old.credential_name.is_some() || old.api_key_env.is_some() {
                provider.credential_name = old.credential_name.clone();
                provider.api_key_env = old.api_key_env.clone();
            }
        }
        // Otherwise apply per-provider slot (or keyless default for local endpoints without key).
        if provider.credential_name.is_none() && provider.api_key_env.is_none() {
            if is_local_keyless_default(&provider) && !has_stored_key {
                provider.credential_name = None;
                provider.api_key_env = None;
            } else {
                provider.credential_name = Some(slot.clone());
                provider.api_key_env = Some(slot.clone());
            }
        }
    }

    tokio::task::spawn_blocking(move || -> Result<Value, GuiError> {
        let edit = match original_name {
            Some(orig) if !orig.trim().is_empty() => ModelEdit::Edit {
                original: orig,
                name,
                provider,
            },
            _ => ModelEdit::Add { name, provider },
        };
        let saved = save_model_edit(&path, edit)
            .map_err(|e| GuiError::config(format!("保存供应商失败：{e}")))?;
        Ok(json!({ "providers": saved.providers, "routing": saved.routing }))
    })
    .await
    .map_err(|e| GuiError::new("task", e.to_string()))?
}

#[tauri::command]
async fn set_provider_api_key(name: String, api_key: String) -> Result<Value, GuiError> {
    let clean = api_key.trim().to_owned();
    if clean.is_empty() {
        return Err(GuiError::config("API 密钥不能为空。"));
    }
    let path = config_path();
    let mut provider = AppConfig::from_file(&path)
        .map_err(|e| GuiError::config(format!("读取配置失败：{e}")))?
        .providers
        .get(&name)
        .cloned()
        .ok_or_else(|| GuiError::config(format!("未找到供应商「{name}」。")))?;
    let slot = existing_private_slot(&provider).unwrap_or_else(|| provider_key_slot(&name));
    write_private_secret(&slot, &clean).await?;
    provider.credential_name = Some(slot.clone());
    provider.api_key_env = Some(slot);

    tokio::task::spawn_blocking(move || -> Result<Value, GuiError> {
        let saved = save_model_edit(
            &path,
            ModelEdit::Edit {
                original: name.clone(),
                name,
                provider,
            },
        )
        .map_err(|e| GuiError::config(format!("绑定密钥失败：{e}")))?;
        Ok(json!({ "providers": saved.providers, "routing": saved.routing }))
    })
    .await
    .map_err(|e| GuiError::new("task", e.to_string()))?
}

#[tauri::command]
async fn clear_provider_api_key(name: String) -> Result<Value, GuiError> {
    let path = config_path();
    let mut provider = AppConfig::from_file(&path)
        .map_err(|e| GuiError::config(format!("读取配置失败：{e}")))?
        .providers
        .get(&name)
        .cloned()
        .ok_or_else(|| GuiError::config(format!("未找到供应商「{name}」。")))?;
    let slot = existing_private_slot(&provider).unwrap_or_else(|| provider_key_slot(&name));
    remove_private_secret(&slot).await?;
    if is_local_keyless_default(&provider) {
        provider.credential_name = None;
        provider.api_key_env = None;
    } else {
        provider.credential_name = Some(slot.clone());
        provider.api_key_env = Some(slot);
    }
    tokio::task::spawn_blocking(move || -> Result<Value, GuiError> {
        let saved = save_model_edit(
            &path,
            ModelEdit::Edit {
                original: name.clone(),
                name,
                provider,
            },
        )
        .map_err(|e| GuiError::config(format!("更新配置失败：{e}")))?;
        Ok(json!({ "providers": saved.providers, "routing": saved.routing }))
    })
    .await
    .map_err(|e| GuiError::new("task", e.to_string()))?
}

#[tauri::command]
async fn remove_provider(name: String) -> Result<Value, GuiError> {
    let path = config_path();
    tokio::task::spawn_blocking(move || -> Result<Value, GuiError> {
        let saved = save_model_edit(&path, ModelEdit::Remove { name })
            .map_err(|e| GuiError::config(format!("删除供应商失败：{e}")))?;
        Ok(json!({ "providers": saved.providers, "routing": saved.routing }))
    })
    .await
    .map_err(|e| GuiError::new("task", e.to_string()))?
}

#[tauri::command]
async fn bind_role(role: String, provider: String, model: Option<String>) -> Result<Value, GuiError> {
    if !["speech", "brain", "decide", "motor", "verify"].contains(&role.as_str()) {
        return Err(GuiError::config(format!("未知的角色：{role}")));
    }
    let builtin = matches!(
        provider.as_str(),
        "disabled" | "passthrough" | "local" | "direct" | "os"
    );
    let model_clean = model.map(|m| m.trim().to_owned()).filter(|m| !m.is_empty());
    let route = if builtin {
        RoleRoute::Named(provider)
    } else if let Some(model) = model_clean {
        RoleRoute::WithModel { provider, model }
    } else {
        RoleRoute::Named(provider)
    };
    let path = config_path();
    tokio::task::spawn_blocking(move || -> Result<Value, GuiError> {
        let saved = save_model_edit(&path, ModelEdit::Bind { role, route })
            .map_err(|e| GuiError::config(format!("绑定角色失败：{e}")))?;
        Ok(json!({ "providers": saved.providers, "routing": saved.routing }))
    })
    .await
    .map_err(|e| GuiError::new("task", e.to_string()))?
}

#[tauri::command]
async fn test_provider(name: String, role: Option<String>) -> Result<Value, GuiError> {
    let path = config_path();
    if !path.exists() {
        return Err(GuiError::config("配置文件不存在，请先保存供应商配置。"));
    }
    let fut = deskdive::cli::dispatch_provider(
        &path,
        deskdive::cli::ProviderCommand::Test { name, role },
    );
    let res = tokio::time::timeout(Duration::from_secs(25), fut)
        .await
        .map_err(|_| GuiError::new("timeout", "连通性探测超时（25 秒）。"))?;
    res.map_err(GuiError::from)
}

// ===================== Credentials =====================

#[tauri::command]
async fn list_credentials() -> Result<Vec<String>, GuiError> {
    let (ok, code, stdout, _stderr) = run_cli(&["credential", "list"], 20).await?;
    if !ok {
        return Err(GuiError::new(
            "credential_error",
            format!("读取密钥列表失败（退出码 {code}）：{stdout}"),
        ));
    }
    let v = parse_json_output(&stdout).ok_or_else(|| GuiError::new("invalid_data", "密钥列表解析失败"))?;
    Ok(v.get("credentials")
        .and_then(Value::as_array)
        .map(|arr| arr.iter().filter_map(Value::as_str).map(str::to_owned).collect())
        .unwrap_or_default())
}

#[tauri::command]
async fn set_credential(name: String, value: String) -> Result<Value, GuiError> {
    let name = name.trim().to_owned();
    if name.is_empty() {
        return Err(GuiError::config("密钥名称（环境变量名）不能为空。"));
    }
    if value.trim().is_empty() {
        return Err(GuiError::config("密钥内容不能为空。"));
    }
    let (ok, code, stdout, stderr) =
        run_cli_stdin(&["credential", "set", &name, "--stdin"], Some(format!("{value}\n")), 30).await?;
    if !ok {
        return Err(GuiError::new(
            "credential_error",
            format!("保存密钥失败（{code}）：{} {}", stdout.trim(), stderr.trim()),
        ));
    }
    Ok(json!({ "stored": true, "name": name }))
}

#[tauri::command]
async fn remove_credential(name: String) -> Result<Value, GuiError> {
    let (ok, code, stdout, stderr) = run_cli(&["credential", "remove", &name], 20).await?;
    if !ok {
        return Err(GuiError::new(
            "credential_error",
            format!("删除密钥失败（{code}）：{} {}", stdout.trim(), stderr.trim()),
        ));
    }
    Ok(json!({ "removed": true }))
}

// ===================== Usage & History =====================

#[tauri::command]
async fn get_usage(days: usize) -> Result<Value, GuiError> {
    tokio::task::spawn_blocking(move || -> Result<Value, GuiError> {
        let root = config_root()?;
        let ledger = JsonlLedger::new(root.join("telemetry")).map_err(GuiError::from)?;
        let days = days.clamp(1, 365);
        let summary = ledger.usage_summary(days).map_err(GuiError::from)?;
        let records = ledger.usage_records(days).map_err(GuiError::from)?;
        let mut daily_map: BTreeMap<String, (u64, u64, u64, u64, u64)> = BTreeMap::new();
        for r in &records {
            let (y, m, d) = civil_date_from_days((r.timestamp_ms / 86_400_000) as i64);
            let key = format!("{y:04}-{m:02}-{d:02}");
            let slot = daily_map.entry(key).or_insert((0, 0, 0, 0, 0));
            slot.0 += r.input_tokens + r.output_tokens;
            slot.1 += r.input_tokens;
            slot.2 += r.output_tokens;
            slot.3 += r.micro_usd.unwrap_or(0);
            slot.4 += 1;
        }
        let daily: Vec<Value> = daily_map
            .into_iter()
            .map(|(date, (tokens, input, output, micro_usd, count))| {
                json!({
                    "date": date,
                    "tokens": tokens,
                    "inputTokens": input,
                    "outputTokens": output,
                    "microUsd": micro_usd,
                    "records": count,
                })
            })
            .collect();
        Ok(json!({
            "summary": summary,
            "daily": daily,
        }))
    })
    .await
    .map_err(|e| GuiError::new("task", e.to_string()))?
}

#[tauri::command]
async fn get_history(days: usize) -> Result<Value, GuiError> {
    tokio::task::spawn_blocking(move || -> Result<Value, GuiError> {
        let root = config_root()?;
        let ledger = JsonlLedger::new(root.join("telemetry")).map_err(GuiError::from)?;
        let mut records = ledger.history_records(days.clamp(1, 365)).map_err(GuiError::from)?;
        records.sort_by_key(|r| std::cmp::Reverse(r.timestamp_ms));
        serde_json::to_value(records).map_err(GuiError::from)
    })
    .await
    .map_err(|e| GuiError::new("task", e.to_string()))?
}

#[tauri::command]
async fn replay_history(session_id: String, timestamp_ms: Option<u64>) -> Result<Value, GuiError> {
    let uuid = uuid::Uuid::parse_str(&session_id)
        .map_err(|_| GuiError::config("无效的会话 ID（UUID）。"))?;
    let resp = ipc_request(
        IpcRequest::ReplayHistory {
            session_id: uuid,
            timestamp_ms,
        },
        30,
    )
    .await?;
    unwrap_response(resp)
}

// ===================== Memory =====================

#[tauri::command]
async fn memory_list() -> Result<NormalizedMemory, GuiError> {
    match ipc_request(IpcRequest::MemoryRead { profile: None }, 6).await {
        Ok(resp) => normalize_ipc_memory(unwrap_response(resp)?, true),
        Err(_) => {
            let snap = tokio::task::spawn_blocking(|| {
                local_memory_store()?.load().map_err(GuiError::from)
            })
            .await
            .map_err(|e| GuiError::new("task", e.to_string()))??;
            Ok(snapshot_to_memory(snap, false))
        }
    }
}

#[tauri::command]
async fn memory_add(entry: String) -> Result<NormalizedMemory, GuiError> {
    let clean = entry.trim().to_owned();
    if clean.is_empty() || clean.contains(['\r', '\n']) {
        return Err(GuiError::config("记忆条目不能为空且不能包含换行。"));
    }
    let req = IpcRequest::MemoryAppend {
        profile: None,
        entry: clean.clone(),
    };
    match ipc_request(req, 10).await {
        Ok(resp) => normalize_ipc_memory(unwrap_response(resp)?, true),
        Err(e) if e.code == "not_connected" => {
            let snap = tokio::task::spawn_blocking(move || -> Result<deskdive::config::MemorySnapshot, GuiError> {
                let store = local_memory_store()?;
                let old = store.load().map_err(GuiError::from)?;
                let mut lines: Vec<&str> = old.text.lines().collect();
                lines.push(&clean);
                store.replace(old.revision, &lines.join("\n")).map_err(GuiError::from)
            })
            .await
            .map_err(|e| GuiError::new("task", e.to_string()))??;
            Ok(snapshot_to_memory(snap, false))
        }
        Err(e) => Err(e),
    }
}

#[tauri::command]
async fn memory_forget(index: usize, revision: Option<u64>) -> Result<NormalizedMemory, GuiError> {
    let req = IpcRequest::MemoryForget {
        profile: None,
        revision: revision.map(MemoryRevision),
        index,
    };
    match ipc_request(req, 10).await {
        Ok(resp) => normalize_ipc_memory(unwrap_response(resp)?, true),
        Err(e) if e.code == "not_connected" => {
            let snap = tokio::task::spawn_blocking(move || -> Result<deskdive::config::MemorySnapshot, GuiError> {
                let store = local_memory_store()?;
                let old = store.load().map_err(GuiError::from)?;
                if let Some(expected) = revision
                    && expected != old.revision.0
                {
                    return Err(GuiError::new("already_exists", "记忆已被其他进程修改，请刷新后重试。"));
                }
                let mut lines: Vec<&str> = old.text.lines().collect();
                if index >= lines.len() {
                    return Err(GuiError::config("要删除的记忆条目索引超出范围。"));
                }
                lines.remove(index);
                store.replace(old.revision, &lines.join("\n")).map_err(GuiError::from)
            })
            .await
            .map_err(|e| GuiError::new("task", e.to_string()))??;
            Ok(snapshot_to_memory(snap, false))
        }
        Err(e) => Err(e),
    }
}

#[tauri::command]
async fn memory_reload() -> Result<NormalizedMemory, GuiError> {
    match ipc_request(IpcRequest::MemoryReload, 10).await {
        Ok(resp) => normalize_ipc_memory(unwrap_response(resp)?, true),
        Err(_) => memory_list().await,
    }
}

// ===================== Connect & Uplinks =====================

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectHostStatus {
    pub host: String,
    pub name: String,
    pub description: String,
    pub config_path: String,
    pub config_exists: bool,
    pub registered: bool,
}

fn host_entry(slug: &str) -> Option<(deskdive::connect::HostKind, &'static str, &'static str)> {
    use deskdive::connect::HostKind::*;
    Some(match slug {
        "claude-code" => (ClaudeCode, "Claude Code", "Anthropic 官方终端编程助手（~/.claude.json）"),
        "codex" => (Codex, "Codex CLI", "OpenAI Codex 命令行工具（~/.codex/config.toml）"),
        "cursor" => (Cursor, "Cursor", "AI 代码编辑器（~/.cursor/mcp.json）"),
        "opencode" => (OpenCode, "OpenCode", "开源终端编程 Agent（~/.config/opencode/opencode.json）"),
        "antigravity" => (Antigravity, "Antigravity", "Google Antigravity IDE（~/.gemini/config/mcp_config.json）"),
        "github-copilot" => (GithubCopilot, "GitHub Copilot", "GitHub Copilot CLI（~/.copilot/mcp-config.json）"),
        _ => return None,
    })
}

#[tauri::command]
async fn list_connect_hosts() -> Result<Vec<ConnectHostStatus>, GuiError> {
    tokio::task::spawn_blocking(|| -> Result<Vec<ConnectHostStatus>, GuiError> {
        let slugs = [
            "claude-code",
            "codex",
            "cursor",
            "opencode",
            "antigravity",
            "github-copilot",
        ];
        let mut out = Vec::new();
        for slug in slugs {
            let Some((kind, name, desc)) = host_entry(slug) else {
                continue;
            };
            let path = kind.default_path().unwrap_or_default();
            let raw = std::fs::read_to_string(&path).unwrap_or_default();
            let registered = if raw.is_empty() {
                false
            } else if slug == "codex" {
                raw.parse::<toml_edit::DocumentMut>()
                    .ok()
                    .and_then(|d| d.get("mcp_servers").and_then(|i| i.get("deskdive")).cloned())
                    .is_some()
            } else {
                serde_json::from_str::<Value>(&raw)
                    .ok()
                    .and_then(|v| {
                        let section = if slug == "opencode" { "mcp" } else { "mcpServers" };
                        v.get(section)
                            .and_then(|m| m.get("deskdive"))
                            .cloned()
                    })
                    .is_some()
            };
            out.push(ConnectHostStatus {
                host: slug.to_owned(),
                name: name.to_owned(),
                description: desc.to_owned(),
                config_path: path.to_string_lossy().to_string(),
                config_exists: path.exists(),
                registered,
            });
        }
        Ok(out)
    })
    .await
    .map_err(|e| GuiError::new("task", e.to_string()))?
}

#[tauri::command]
async fn set_connect_host(host: String, connect_flag: bool) -> Result<Value, GuiError> {
    if host_entry(&host).is_none() {
        return Err(GuiError::config(format!("不支持的主机类型：{host}")));
    }
    let sub = if connect_flag { "connect" } else { "disconnect" };
    let (ok, code, stdout, stderr) = run_cli(&[sub, &host], 30).await?;
    if !ok {
        return Err(GuiError::new(
            "connect_error",
            format!("操作失败（{code}）：{} {}", stdout.trim(), stderr.trim()),
        ));
    }
    Ok(json!({
        "ok": true,
        "outcome": parse_json_output(&stdout).unwrap_or(Value::String("ok".into())),
    }))
}

#[tauri::command]
async fn uplink_list() -> Result<Value, GuiError> {
    let resp = ipc_request(IpcRequest::UplinkList, 10).await?;
    unwrap_response(resp)
}

#[tauri::command]
async fn uplink_action(
    action: String,
    name: Option<String>,
    text: Option<String>,
    job_ref: Option<String>,
) -> Result<Value, GuiError> {
    let parse_job = |s: &Option<String>| -> Result<deskdive::daemon::JobRef, GuiError> {
        let raw = s.as_deref().unwrap_or("");
        let uuid = uuid::Uuid::parse_str(raw)
            .map_err(|_| GuiError::config(format!("无效的任务 ID：{raw}")))?;
        Ok(deskdive::daemon::JobRef(uuid))
    };
    let req = match action.as_str() {
        "prompt" => IpcRequest::UplinkPrompt {
            name: name.unwrap_or_default(),
            text: text.unwrap_or_default(),
        },
        "cancel" => IpcRequest::UplinkCancel {
            job_ref: parse_job(&job_ref)?,
        },
        "steer" => IpcRequest::UplinkSteer {
            job_ref: parse_job(&job_ref)?,
            text: text.unwrap_or_default(),
        },
        "progress" => IpcRequest::UplinkProgress {
            job_ref: parse_job(&job_ref)?,
            after_seq: 0,
            limit: Some(50),
        },
        _ => return Err(GuiError::config(format!("未知的本地 Agent 操作：{action}"))),
    };
    let resp = ipc_request(req, 60).await?;
    unwrap_response(resp)
}

// ===================== Diagnostics & Files =====================

#[tauri::command]
async fn run_self_check() -> Result<Value, GuiError> {
    let (ok, code, stdout, stderr) = run_cli(&["self-check"], 40).await?;
    Ok(json!({
        "ok": ok,
        "exitCode": code,
        "data": parse_json_output(&stdout),
        "raw": stdout,
        "stderr": stderr,
    }))
}

#[tauri::command]
async fn run_doctor(auth: bool, all_routes: bool) -> Result<Value, GuiError> {
    let mut args = vec!["doctor"];
    if auth {
        args.push("--auth");
    }
    if all_routes {
        args.push("--all-routes");
    }
    let (ok, code, stdout, stderr) = run_cli(&args, 90).await?;
    Ok(json!({
        "ok": ok,
        "exitCode": code,
        "data": parse_json_output(&stdout),
        "raw": stdout,
        "stderr": stderr,
    }))
}

#[tauri::command]
async fn open_path(path: String) -> Result<(), GuiError> {
    let p = PathBuf::from(&path);
    if path.trim().is_empty() {
        return Err(GuiError::config("路径不能为空。"));
    }
    if !p.exists() {
        if let Some(parent) = p.parent() {
            std::fs::create_dir_all(parent)?;
        }
    }
    let target = if p.is_file() {
        p.parent().map(Path::to_path_buf).unwrap_or(p)
    } else {
        p
    };
    #[cfg(target_os = "windows")]
    {
        let mut cmd = std::process::Command::new("explorer.exe");
        cmd.arg(&target);
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
        cmd.spawn()?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open").arg(&target).spawn()?;
    }
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open").arg(&target).spawn()?;
    }
    Ok(())
}

#[tauri::command]
async fn record_control(action: String) -> Result<Value, GuiError> {
    let req = match action.as_str() {
        "start" => IpcRequest::RecordStart,
        "stop" => IpcRequest::RecordStop,
        "status" => IpcRequest::RecordStatus,
        _ => return Err(GuiError::config(format!("未知的录屏操作：{action}"))),
    };
    let resp = ipc_request(req, 30).await?;
    unwrap_response(resp)
}

#[tauri::command]
async fn list_skins() -> Result<Vec<String>, GuiError> {
    tokio::task::spawn_blocking(|| -> Result<Vec<String>, GuiError> {
        let root = config_root()?;
        let ids = deskdive::overlay::companion::SkinCatalog::new(&root)
            .and_then(|catalog| catalog.list_skins())
            .map_err(GuiError::from)?;
        Ok(ids.into_iter().map(|id| id.as_str().to_owned()).collect())
    })
    .await
    .map_err(|e| GuiError::new("task", e.to_string()))?
}

fn cli_config_override() -> Option<PathBuf> {
    let mut args = std::env::args_os().skip(1);
    while let Some(arg) = args.next() {
        let s = arg.to_string_lossy();
        if s == "--config" {
            return args.next().map(PathBuf::from);
        }
        if let Some(rest) = s.strip_prefix("--config=") {
            return Some(PathBuf::from(rest));
        }
    }
    None
}

fn main() {
    let _ = CONFIG_OVERRIDE.set(cli_config_override());
    tauri::Builder::default()
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_system_info,
            get_status,
            daemon_start,
            daemon_stop,
            daemon_restart,
            daemon_logs,
            send_prompt,
            get_session_events,
            session_control,
            update_runtime_settings,
            set_mode_local,
            observe_screen,
            get_config,
            save_config_raw,
            update_config_values,
            save_provider,
            set_provider_api_key,
            clear_provider_api_key,
            remove_provider,
            bind_role,
            test_provider,
            list_credentials,
            set_credential,
            remove_credential,
            get_usage,
            get_history,
            replay_history,
            memory_list,
            memory_add,
            memory_forget,
            memory_reload,
            list_connect_hosts,
            set_connect_host,
            uplink_list,
            uplink_action,
            run_self_check,
            run_doctor,
            open_path,
            record_control,
            list_skins,
        ])
        .run(tauri::generate_context!())
        .expect("error while running DeskDive GUI");
}
