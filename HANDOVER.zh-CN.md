# DeskDive 中文现代图形界面版 · 开发交接文档

> 面向后续接手本仓库继续开发的开发者或 AI Agent。读完本文即可了解架构边界、构建发布流程、API Key 独立存储机制、踩过的坑与下一步建议。
> 文档对应仓库：`https://github.com/EvershotHead/DeskDive`（上游：`https://github.com/lymvista/DeskDive`）。

---

## 1. 项目背景与当前状态

- **上游项目**：DeskDive 是一个纯 Rust 编写的桌面 AI 智能体（定位类似开源版 OpenAI Skydive），核心是常驻守护进程（daemon）+ 五角色推理路由（`Speech` / `Brain` / `Decide` / `Motor` / `Verify`）+ 本地安全门控（物理输入接管、本地确认卡片、双击 Esc 急停）+ 原生悬浮窗（HUD）+ MCP / ACP / CLI 接入。
- **为什么要做这个 fork**：原版 `deskdive ui` 打开的并不是桌面图形窗口，而是基于 `ratatui` 的终端字符界面（TUI），只有四个文本视图，对普通用户非常难用；默认配置偏英文，API Key 需要手动填环境变量名。
- **本 fork 做了什么**：
  1. 新增了一个完整的现代图形界面（`gui/`），技术栈为 **Tauri v2（Rust 后端 + 系统 WebView2）+ React 19 + TypeScript + Tailwind CSS v3.4 + lucide-react 图标**。打包成 zip 仅约 11.9 MB（不打包 Chromium，不是 Electron）。
  2. **全界面简体中文汉化**：GUI 默认简体中文（标题栏/设置可切 English，并联动 HUD/TUI 语言）；守护进程 IPC 错误在 `zh-CN` 下返回自然中文；交互式 CLI / TUI 残留英文提示汉化；`deskdive.example.toml` 的 `locale` 改为 `zh-CN`。
  3. **API 密钥改为按供应商独立保存、直接粘贴**：用户不需要看到或填写任何环境变量名，在「添加/编辑供应商」弹窗或「API 密钥管理」页直接粘贴密钥即可，每个供应商独立槽位互不覆盖（详见第 5 节）。
- **当前分支与发布状态**：
  - `main` 分支已推送到 `https://github.com/EvershotHead/DeskDive`。
  - GitHub Release `v0.4.2-zh-gui.1` 已发布预编译包 `DeskDive-v0.4.2-zh-GUI-win64.zip`（含 `deskdive.exe` 与 `deskdive-gui.exe`、许可证、`使用说明.txt`、`SHA256SUMS.txt`）。
  - 原版 `deskdive ui`（TUI）完整保留，未删改其入口。

---

## 2. 本机开发环境与路径约定（重要）

当前开发在 Windows 11（2560×1600，1.5x DPI 缩放）上进行：

| 项目 | 位置 / 版本 / 说明 |
| --- | --- |
| 本地源码仓库 | `D:\AIFiles\DeskdiveUI\DeskDive` |
| 便携发布目录 / zip | `D:\AIFiles\DeskdiveUI\dist-release\` |
| 辅助脚本与日志归档 | `D:\AIFiles\DeskdiveUI\_build_tools\`（含 `cdp.mjs` CDP 调试工具、`import-msvc.ps1` 环境导入脚本、`publish_release.ps1` 发布脚本） |
| Rust 工具链 | `~/.cargo/bin`（Rust 1.100.1，已装 `stable-x86_64-pc-windows-msvc` 与 `-gnu`，主用 MSVC） |
| MSVC C++ 编译环境 | VS 2022 BuildTools（MSVC `14.44.35207`，Win10 SDK `10.0.26100.0`） |
| WebView2 | 系统已安装 `159.0.4402.72` |
| Node / npm | Node `v25.9.0` / npm `11.12.1`（Node 25 原生自带 `fetch` 和 `WebSocket`，写 CDP 脚本无需装 `ws`） |

**本机网络与代理（不在本机联网时请注意）**：
- 直连 `github.com` 会超时。本机代理监听在 **`http://127.0.0.1:7890`**。
- 已写入全局 git 配置：`http.proxy=http://127.0.0.1:7890`、`http.sslBackend=openssl`、`http.version=HTTP/1.1`（schannel 直连走代理曾出现 TLS EOF，改 openssl + HTTP/1.1 后稳定）。
- 已在 `~/.cargo/config.toml` 写入 `[http] proxy = "http://127.0.0.1:7890"`。
- 用 PowerShell 的 `Invoke-RestMethod` 调 GitHub API 时需显式加 `-Proxy 'http://127.0.0.1:7890'`；`Invoke-WebRequest` 在 PS 5.1 非交互模式下会报 IE 解析错误，尽量用 `Invoke-RestMethod` 或 `curl.exe`。
- **GitHub 凭据**：已存在 Windows 凭据管理器中（用户名 `EvershotHead`，可用 `"protocol=https`nhost=github.com`n`n" | git credential fill` 在内存中读取 `password=`）。**严禁把 token 打印到控制台、写入脚本或提交到仓库。**
- 若换到另一台电脑开发，请检查并调整或去掉上述代理设置（`git config --global --unset http.proxy`、`~/.cargo/config.toml`）。

---

## 3. 仓库架构与文件地图

### 3.1 Cargo 工作区结构（特意隔离）

- 根目录 `Cargo.toml` 是原版 `deskdive` 包（`[lib]` 在 `src/lib.rs`，`[[bin]]` 为 `deskdive`），**没有**把 Tauri 加进根依赖，根 `Cargo.lock` 保持可用 `--locked` 构建。这样核心测试和 CLI 编译不受 Tauri 影响。
- `gui/src-tauri/Cargo.toml` 的 `[package] name = "deskdive-gui"` 带有一个**空的 `[workspace]`**——让它成为独立 Cargo 工作区，有自己的 `gui/src-tauri/Cargo.lock`。
- 它通过 `deskdive = { path = "../..", default-features = false }` 依赖核心 crate。
- **关键 feature**：`tauri = { version = "2", features = ["custom-protocol"] }`。
  - **为什么必须开 `custom-protocol`**：Tauri 2 的 `cfg(dev)`（`tauri-build` 的 `is_dev()`）取决于 `tauri` 是否编译了 `custom-protocol` feature，而不是 `debug`/`release` profile！不开它时，即使 `cargo build --release` 也会去读 `devUrl`（`http://127.0.0.1:1420`）导致 `ERR_CONNECTION_REFUSED` 白屏。开启后，`cargo build` / `cargo run`（含 Debug）都会内嵌 `gui/dist/` 并通过 `http://tauri.localhost` 加载。
  - `gui/src-tauri/build.rs` 里加了 `println!("cargo:rerun-if-changed=../dist");` 和 `icons/icon.ico`：Vite 构建出来的文件名带哈希（如 `index-XXXX.js`），不加这行时单纯 `npm run build` 改文件名不会触发 Cargo 重编，导致嵌进去的还是旧前端！**每次改前端后先 `npm run build` 再 `cargo build`**。

### 3.2 核心侧（`src/`）修改清单

| 文件 | 改动 | 兼容性说明 |
| --- | --- | --- |
| `src/daemon/lifecycle.rs` | 新增 `SessionEventKind`（`state`/`text`/`error`）、`SessionEventEntry`、`SessionEventPage` | 纯新增类型，`rename_all = "snake_case"` |
| `src/daemon/mod.rs` | 导出上述 3 个类型 | 纯新增 re-export |
| `src/daemon/ipc.rs` | `IpcRequest::SessionEvents { after_seq, limit }` 和 `IpcResponse::SessionEvents(SessionEventPage)` | 增量枚举变体，不修改旧变体；`IPC_PROTOCOL_VERSION` 仍为 `2` |
| `src/daemon/server.rs` | ① `Resident` 增加 `session_events`（`Arc<Mutex<VecDeque>>`）与 `session_event_seq`（`Arc<AtomicU64>`）及 `spawn_session_events_bridge`、`session_event_page`；② `request()` 在 locale 为 `zh-CN` 时把 `Error.message` 替换为 `localized_error_message`；③ `spawn_console` 优先启动同目录的 `deskdive-gui` | 旧客户端不调用新请求完全不受影响；`code` 不变只改中文 `message` |
| `src/cli/mod.rs` | 新增 `Command::Gui`（`deskdive gui`） | 纯新增子命令，未改 `Command::Ui` 结构 |
| `src/main.rs` | `execute` 中处理 `Command::Gui`：找 `DESKDIVE_GUI_BIN` 或同级 `deskdive-gui[.exe]`，透传 `--config`，Windows 下以 `DETACHED_PROCESS` 拉起 | 若找不到 GUI 二进制则给出中文报错 |
| `src/interactive.rs` | `run` / `attached` 的提示与错误文案在 `locale == Locale::ZhCn` 时输出中文（新增辅助 `status_locale`） | 默认英文分支不变 |
| `src/tui/run.rs` | 硬编码 `"Steer delivery unknown. Not retried."` 在中文 locale 下显示中文 | 未新增 `MsgKey`（见下方测试红线） |

**测试红线**：`src/i18n/mod.rs` 的测试 `all_419_keys_have_clean_translations_and_ascii_fallbacks` 硬编码断言 `MsgKey::ALL.len() == 419`，且检查每个 key 的槽位占位符与 ASCII fallback。**不要随意往 `MsgKey` 宏里加 key**；GUI 文案都放在前端 `gui/src/i18n.tsx` 里。也不要破坏 `IpcRequest` 的 `#[serde(deny_unknown_fields)]` 与旧字段默认值标注（新增字段必须 `#[serde(default)]`）。

### 3.3 GUI 前端与 Tauri 后端文件地图（`gui/`）

- `src-tauri/src/main.rs`（单文件后端，约 1400 行）：
  - `config_path()` / `CONFIG_OVERRIDE`：支持启动参数 `--config <path>` 覆盖配置路径；`run_cli_stdin` 会自动给子进程带上全局 `--config`（clap `global = true` 接受放在子命令前），方便隔离测试。
  - `find_deskdive_bin()`：找同级目录的 `deskdive.exe`（因此两个 exe 必须放同一目录），支持 `DESKDIVE_BIN` 环境变量指定。
  - `run_cli` / `run_cli_stdin`：调用 `deskdive.exe --json --locale zh-CN ...`（Windows 加 `CREATE_NO_WINDOW = 0x0800_0000` 防黑窗闪屏），外层 `tokio::time::timeout` + `spawn_blocking`。
  - 所有 `#[tauri::command]` 都返回 `Result<T, GuiError>`，`GuiError { code, message }` 可 Serialize，前端 invoke reject 得到 `{ code, message }`。
  - 注册的命令（通过 `invoke_handler!`）：系统/守护进程（`get_system_info`、`get_status`、`daemon_start/stop/restart`、`daemon_logs`）、会话（`send_prompt`、`get_session_events`、`session_control`、`update_runtime_settings`、`set_mode_local`、`observe_screen`）、配置（`get_config`、`save_config_raw`、`update_config_values`）、供应商与密钥（`save_provider`、`set_provider_api_key`、`clear_provider_api_key`、`remove_provider`、`bind_role`、`test_provider`、`list_credentials`、`set_credential`、`remove_credential`）、用量与历史（`get_usage`、`get_history`、`replay_history`）、记忆（`memory_list/add/forget/reload`）、接入（`list_connect_hosts`、`set_connect_host`、`uplink_list`、`uplink_action`）、诊断（`run_self_check`、`run_doctor`、`open_path`）、其他（`record_control`、`list_skins`）。
- `src/api.ts`：前端唯一调用入口 `api.xxx()` 与 `call<T>(cmd, args)`，把 invoke 错误统一包装成 `ApiError(code, message)`，另有格式化函数 `fmtNum`、`fmtUsd`、`fmtDurationMs`、`fmtDateTime`。
- `src/i18n.tsx`：`I18nProvider`（默认 `zh-CN`，`localStorage` 键 `deskdive.gui.locale`）、`useI18n()`、共享标签函数（`modeLabel`、`modeDesc`、`pacingLabel`、`stateLabel`、`roleName`、`pauseCauseText`、`outcomeLabel`、`friendlyError`）。**所有 `toast.error` 都应套一层 `friendlyError(err, locale)`**。
- `src/context/AppContext.tsx`：**核心全局状态与流式会话引擎**（切页不丢聊天与连接）：
  - 每 1.1s 轮询 `get_status` 更新 `status` 和 `connected`；
  - 守护进程连接时每 600ms 调 `get_session_events` 拉增量事件：`text` 追加到当前气泡（`openBubbleIdRef`），`state` 变化管理气泡开关（`ready`/`terminated` 延迟 450ms 关闭以接住尾包），`error` 写入气泡 `error` 字段或生成通知；若守护进程不支持新接口（EOF/`invalid_data`）会自动把 `journalSupportedRef` 置 false 降级为按 `sendPrompt` 终态显示；
  - `changeMode` / `applyPatch` 处理「在线改设置 vs 离线写 TOML 回退 vs 放宽模式需确认重启」；
  - 全局确认弹窗 `modeConfirm` 与 `writeModeAndRestart`。
- `src/components/`：
  - `Titlebar.tsx`：无边框窗口自定义标题栏（`decorations: false`），用 `data-tauri-drag-region` 拖动、`@tauri-apps/api/window` 的 `getCurrentWindow()` 最小化/最大化/关闭；窗口可见性在 `src-tauri` `setup` 中 `window.show()`（配置里 `visible: false` 防止白屏闪烁）。
  - `Sidebar.tsx`：7 个导航项 + 底部会话卡片（状态、模式、暂停/恢复、急停、重置）。
  - `Primitives.tsx`：`LogoMark`（自绘 SVG 折纸飞机）、`Toggle`、`Select`（包原生 `<select>`）、`ToneBadge`、`Modal`（用 `createPortal` 挂 body，`maxWidth` 参数必须生效到内部卡片上）、`ConfirmDialog`、`ToastProvider`/`useToast`、`CopyButton`、`PageHeader`。
- `src/pages/`：`ConsolePage`、`ModelsPage`、`ActivityPage`、`MemoryPage`、`ConnectPage`、`DiagnosticsPage`、`SettingsPage`、`OnboardingModal`（在 `App.tsx` 中控制弹出：当无 providers 或未存在配置文件且未在本次会话跳过时弹出）。
- `src/index.css`：深浅色 CSS 变量（`.dark` 覆盖 `:root`）、`.card`/`.btn-primary` 等组件层类、细滚动条样式。**主题切换不要混用硬编码颜色**。

---

## 4. 前后端数据形状与安全门控约定（踩坑高发区）

1. **IPC 响应外层包装**：`IpcResponse` 是 `#[serde(rename_all = "snake_case")]` 枚举：
   - 单元变体如 `Accepted` 序列化为字符串 `"accepted"`；
   - 数据变体如 `IpcResponse::CommandOutcome(outcome)` 序列化为 `{ "command_outcome": "completed" }`；`Settings(s)` → `{ "settings": {...} }`；`Memory` → `{ "memory": {...} }`；`Recording(r)` → `{ "recording": {...} }`。
   - 后端 `unwrap_response` 直接把它转成 JSON 给前端，所以前端要按上述外层 key 解析（`Memory` 在后端已专门归一化成 `NormalizedMemory { profile, revision, entries, online }`，前端直接用驼峰字段）。
2. **字段命名大小写**：
   - 直接由 `deskdive` 核心结构体序列化的对象（如 `DaemonStatus` 内部字段 `session`、`settings`、`active_route`、`hud_style`、`execution_mode`；`AppConfig` 内部 `routing`、`api_key_env`）是 **snake_case**。
   - 我们在 `src-tauri` 自定义标了 `#[serde(rename_all = "camelCase")]` 的输出（`ScreenPreview` 的 `dataUrl`、`observationId`、`activeWindow`；`ConfigBundle` 的 `rawToml`；`ConnectHostStatus` 的 `configPath`）是 **camelCase**。写前端时对照 Rust 结构体确认，不要凭感觉猜。
   - Tauri 命令参数：Rust 写 snake_case（如 `monitor_id`），JS `invoke` 传 camelCase（`monitorId`）——`api.ts` 已统一做好映射。
3. **`Prompt` 阻塞与超时**：`IpcRequest::Prompt` 在服务端会一直等到回合执行完才返回 `CommandOutcome`（不是立即返回）。GUI 用 300s 超时的 `LocalIpcClient` 调用它，同时轮询状态与 `session_events` 实现流式显示；用户可随时点 `session_control("stop")` 终止（终止后阻塞的 `Prompt` 也会返回 `stopped`/`cancelled`）。默认 `LocalIpcClient` 只有 15s 超时，直接调 `connect_default()` 不改超时会超时，注意使用 `.with_timeout(...)`。
4. **物理安全规则（必须保留，不要“优化”掉）**：
   - `Reviewing`（高危确认）只能在原生 HUD 卡片上本地物理点击，IPC/MCP 无法批准。GUI 只显示琥珀色提示横幅 + 「立即停止」按钮（调 `Stop` IPC）。
   - 执行模式严格程度枚举顺序：`ExecutionMode` 派生 `Ord` 为 `Standard < StepConfirm < DryRun < Guide`（对应数值越小越宽松）。IPC 的 `UpdateSettings` 传的是 `local = false`，禁止切到更宽松模式（返回 `local_mode_change_required`），只有本地快捷面板（`local = true`）才能放宽。GUI 对应逻辑在 `AppContext.changeMode`：在线且更严格直接 `updateRuntimeSettings` 生效；更宽松则弹确认框，确认后 `setModeLocal`（`save_runtime_settings_patch` 写 `control.execution_mode`）再 `daemonRestart`。切到 `Guide`/`DryRun` 时服务端会暂停并取消正在执行的动作。

---

## 5. API 密钥独立存储方案（用户明确要求：不要环境变量方式）

### 5.1 核心 `EnvFileStore` 的底层机制（未改动）

`src/config/credentials.rs` 中的 `EnvFileStore` 管理 `~/.config/deskdive/env` 文件（`KEY='value'` 一行一个，Windows 上用 `owner_acl` 调 `powershell.exe` 设置 ACL 使仅当前用户 SID 可读）。

`resolve(provider)` 逻辑：
1. `variable` 取 `profile.credential_env()`，而 `ProfileConfig::credential_env()`（`src/models/routing.rs:156`）**优先返回 `provider.api_key_env`**（为 `None` 才按 kind 取默认如 `OPENAI_API_KEY` 或本地端点 `None`）。
2. `name = provider.credential_name.or(variable)`。
3. 先检查 `std::env::var(variable)`（OS 环境变量非空则优先），否则 `self.lookup(name)` 从私有 `env` 文件读 `name` 对应行；找不到报 `ModelError::MissingEnv`。
4. 名称合法性 `reference()`：`credential_name`（`env=false`）允许字母数字 `_` `.` `-`；`api_key_env`（`env=true`）只允许字母数字 `_` 且不能以数字开头；两者都不能命中 `looks_secret`（含 `sk-`、`ghp_`、`eyj` 等前缀子串）。

### 5.2 本 fork 的独立密钥方案（GUI 与守护进程无缝兼容）

不改核心 `EnvFileStore` 的优先级逻辑，而是利用 `api_key_env` + `credential_name` 同时指向**每个供应商专属槽位**：

- 槽位生成函数在 `gui/src-tauri/src/main.rs` 的 `provider_key_slot(name)`：`deepseek` → `DESKDIVE_KEY_DEEPSEEK`，`test-kimi` → `DESKDIVE_KEY_TEST_KIMI`（非字母数字转 `_`，数字开头补 `P_`）。
- 因为 `api_key_env` 和 `credential_name` 都被赋成同一个 `slot`，`resolve()` 中 `variable == slot` 和 `name == slot`：
  - OS 里几乎不可能存在 `DESKDIVE_KEY_KIMI` 环境变量，不会触发系统环境变量覆盖；
  - 私有文件里读的就是该供应商自己的独立条目。同为 `openai-compat` 的 Kimi 和智谱也各有槽位，不会互相覆盖！
- **核心行为规则（已实现于 `src-tauri` 的 `save_provider` / `set_provider_api_key` / `clear_provider_api_key`）**：
  - **新建供应商**：分配新槽位 `provider_key_slot(name)`；若用户在弹窗里填了 `apiKey`，先写密钥到私有文件槽位，再写 `ProviderConfig`。
  - **编辑供应商但不填新密钥、不点清除**：完全保留原来的 `credential_name` / `api_key_env`（即使重命名供应商也不会丢密钥或换槽位；兼容旧版自定义命名账号）。
  - **本地免密钥默认**：`kind == "ollama"` 或 `openai-compat` 且 endpoint 包含 `127.0.0.1` / `localhost` 时，若没有已存密钥则把 `credential_name`、`api_key_env` 设为 `None` 走 `Keyless`；一旦填入密钥则切换到专属槽位。
  - **清除密钥**：只 `remove` 自己的 `DESKDIVE_KEY_...` 槽位；清完后非本地免密钥供应商仍指向该空槽位（下次报缺密钥而不是偷偷用全局 `OPENAI_API_KEY`），本地免密钥供应商回到 `None`。
  - **绝不删除旧共享变量条目**：清除逻辑只动以 `DESKDIVE_KEY_` 开头的槽位（前端 `clear_provider_api_key` 对旧版供应商计算槽位时也只移除自己的槽位名）。**用户机器上原本已有 `DEEPSEEK_API_KEY`、`OPENAI_API_KEY` 条目，严禁误删！**
  - **密钥读写必须走子进程**：`write_private_secret` / `remove_private_secret` 调用 `deskdive credential set <slot> --stdin` 和 `credential remove <slot>`（带 `CREATE_NO_WINDOW`），因为密钥值走 stdin 不出现在命令行参数，同时避免 GUI release（`windows_subsystem = "windows"`）直接调用 `EnvFileStore::store` 时内部 `powershell.exe` 弹出黑窗口闪现的问题。
- **前端体验**：
  - `ModelsPage.tsx`：添加/编辑弹窗只有密码框「API 密钥」（`form.apiKey`）+ 显示/隐藏眼睛 + 「清除已保存密钥」（`form.clearKey`）。`tomlProvider()` 不再从用户输入构造 `api_key_env`（传 `null` 交后端分配）。卡片上显示 `已设置密钥` / `未设置密钥` / `免密钥（本地）` 和 `••••••••`，有「填写/更换」快捷弹窗（`setProviderApiKey`）。
  - `OnboardingModal.tsx`：只有 `模型 ID`、`接口地址`、`API 密钥` 三个直观字段。
  - `src/i18n.tsx` 的 `friendlyError`：把核心抛出的英文 `"Missing environment variable ..."` 映射为中文「该供应商尚未配置 API 密钥，请到「模型与路由」编辑该供应商或直接为其填入 API 密钥。」。

---

## 6. 构建、打包与发布（Windows 命令模板）

### 6.1 初始化 MSVC 编译环境

每个新 PowerShell 窗口（非开发者终端）都要先导入 `vcvars64.bat`（可用 `D:\AIFiles\DeskdiveUI\_build_tools\import-msvc.ps1`），否则 `link.exe` 会报 `LNK1181: 无法打开输入文件 dbghelp.lib`：

```powershell
$vcvars = "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
$envLines = & cmd.exe /d /s /c "`"$vcvars`" >nul && set" 2>$null
foreach ($line in $envLines) {
  if ($line -match '^([^=]+)=(.*)$') { Set-Item -Path "Env:$($Matches[1])" -Value $Matches[2] -Force }
}
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
$env:CARGO_TARGET_DIR = "D:\AIFiles\DeskdiveUI\DeskDive\target"
```

### 6.2 编译两个 Release 可执行文件

```powershell
# 1. 构建前端（自动先跑 tsc --noEmit 类型检查）
Set-Location D:\AIFiles\DeskdiveUI\DeskDive\gui
npm install   # 本机若 npm 直连慢，可在 .npmrc 临时配 proxy=http://127.0.0.1:7890（勿提交该文件）
npm run build # 输出到 gui/dist/

# 2. 编译核心 deskdive.exe（开启 fat LTO，首次约 5–6 分钟，增量约 1–2 分钟）
Set-Location D:\AIFiles\DeskdiveUI\DeskDive
cargo build --release --locked --bin deskdive

# 3. 编译 GUI deskdive-gui.exe（独立 workspace，增量约 40–50 秒）
Set-Location D:\AIFiles\DeskdiveUI\DeskDive\gui\src-tauri
cargo build --release
```

产物位置：`D:\AIFiles\DeskdiveUI\DeskDive\target\release\deskdive.exe` 和 `deskdive-gui.exe`（因为共享了 `CARGO_TARGET_DIR`，天然在同一目录）。

> 注意：`gui/src-tauri` 的 release profile 是独立默认配置（无 fat LTO），而根包 release 是 `opt-level = "s"`, `lto = "fat"`, `codegen-units = 1`, `strip = "symbols"`。若要打包带 Tauri 原生安装器的包，可安装 `@tauri-apps/cli` 后运行 `npm run tauri build`（当前我们直接分发两个 exe 的 zip，更轻量透明）。

### 6.3 PowerShell 编码坑（已踩两次，务必遵守）

- **`.ps1` 脚本里只要包含中文等非 ASCII 字符，保存时必须带 UTF-8 BOM**，否则 Windows PowerShell 5.1 会按 GBK 解码导致引号错位报 `字符串缺少终止符`。用 `write` 工具写出的是无 BOM UTF-8，执行前需用 `[System.IO.File]::ReadAllBytes` + 加 `EF BB BF` 前缀转换（参考本交接会话中处理 `publish_release.ps1` 的方法）。
- 给 Windows 记事本看的 `使用说明.txt` 也要写 UTF-8 BOM（`[System.Text.UTF8Encoding]::new($true)`），TOML 文件则写**无 BOM UTF-8**（`toml_edit` / `AppConfig` 对 BOM 敏感，写无 BOM 最稳）。
- PowerShell 中运行原生 `cargo`/`git` 命令后若把 stderr `2>&1` 合并，PS 会把 stderr 行包装成 `NativeCommandError` 并使 `$LASTEXITCODE` 看起来异常；判断成败请检查 `$LASTEXITCODE` 数值本身而非管道异常，或用 `cmd /c "cargo ... >log 2>&1"`。

### 6.4 组装便携包并发布 GitHub Release

现成脚本在仓库外的 `D:\AIFiles\DeskdiveUI\_build_tools\publish_release.ps1`（归档目录）：
1. 把 `target/release/deskdive.exe` 和 `deskdive-gui.exe` 复制到 `dist-release/DeskDive-v0.4.2-zh-GUI-win64/`（**复制前确保没有正在运行的该目录下 `deskdive-gui.exe` 进程占用文件**，否则 `Copy-Item` 报 IOException，随后打包会误打进旧 exe——打完后核对文件 `LastWriteTime` 和 SHA256！）。
2. 放入 `LICENSE-MIT`、`LICENSE-APACHE`、`NOTICE`、更新后的 `README.zh-CN.md`、`使用说明.txt`、`SHA256SUMS.txt`。
3. `Compress-Archive` 生成 `DeskDive-v0.4.2-zh-GUI-win64.zip`。
4. `publish_release.ps1` 通过 `git credential fill` 内存取 token，带 `-Proxy 'http://127.0.0.1:7890'` 调 `api.github.com` 创建/更新 Release，并用 `-InFile $zipPath` 上传到 `uploads.github.com`。上传后用返回的 `size` 与本地字节数比对确认完整。

---

## 7. 测试与 UI 自动化调试指南（强烈推荐给下一个 Agent）

### 7.1 官方 Rust 测试基线

```powershell
# 核心 lib 单测：单线程全绿（291 passed, 4 ignored）
cargo test --locked --lib -- --test-threads=1

# CLI 契约集成测试（27 passed）
cargo test --locked --test cli_suite

# 与我们改动直接相关的 4 个套件（合计 90 passed）
cargo test --locked --test daemon_suite --test config_v04_suite --test tui_suite --test telemetry_i18n_suite
```

- 已知现象：`cargo test --lib` **不加 `--test-threads=1`** 在 16 线程同时压 Windows 原生 GDI/HUD 测试时，偶发进程以 `0xc0000409 (STATUS_STACK_BUFFER_OVERRUN)` 异常终止（上游测试并发压力问题，非本次改动逻辑错误）。单线程跑稳定全过。
- 如果新增了 IPC 变体或修改了 `IpcRequest`/`IpcResponse`，务必跑 `daemon_suite` 和 `cli_suite`。
- 运行测试和编译 release 共享 `target` 目录时会互斥等 Cargo 文件锁（日志显示 `Blocking waiting for file lock` 属正常等待，不是死锁）。

### 7.2 GUI 自动化验证：用 WebView2 CDP，不要用 cua.getApp

- 本会话曾尝试 `cua.getApp("...\deskdive-gui.exe")`，弹出的应用访问授权框无人点击而超时（`APP_ACCESS_TIMED_OUT`），规则要求不要再对该应用重试 Computer Use。
- **推荐做法**：给 WebView2 注入调试参数，通过 CDP 直接操控 DOM 与截图，零鼠标键盘干扰、速度极快且可精确验证文本：

```powershell
# 用独立的测试配置文件，隔离用户真实配置！
$testCfg = "D:\AIFiles\DeskdiveUI\_build_tools\test-config\deskdive.toml"
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9223"
Start-Process -FilePath "D:\AIFiles\DeskdiveUI\DeskDive\target\release\deskdive-gui.exe" `
  -WorkingDirectory "D:\AIFiles\DeskdiveUI\DeskDive\target\release" `
  -ArgumentList "--config", $testCfg
Start-Sleep -Seconds 6
# 查看调试目标
node -e "fetch('http://127.0.0.1:9223/json/list').then(r=>r.json()).then(console.log)"
```

- 现成工具脚本（已归档在 `_build_tools`）：
  - `cdp.mjs`：支持 `shot <out.png>`、`eval "<js>"`、`click "<按钮文字>"`、`wait <ms>`，默认连 `9222`（可用环境变量 `CDP_PORT` 指定端口，如 `$env:CDP_PORT='9223'; node ...\cdp.mjs shot ...`）。
  - `verify_keys.mjs`：演示了如何在 React 里给受控 `<input>` 赋值（**必须**用原生原型 setter 触发 React onChange）：
    ```js
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, '文本');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    // input 元素则用 window.HTMLInputElement.prototype
    ```
- **CDP 使用注意**：
  - 若要用 `window.__TAURI_INTERNALS__.invoke('xxx', {...})` 直接调用后端命令做精细断言，在 `Runtime.evaluate` 里加 `awaitPromise: true, returnByValue: true`。
  - **同一个 `identifier`（`com.deskdive.desktop`）的多个 GUI 实例共用 WebView2 user-data 目录**：如果一个实例带 `--remote-debugging-port=9223` 而另一个不带（或端口不同），后启动的实例会因浏览器参数不一致直接退出！并行跑多个实例时请关闭其他实例，或为每个实例设独立 `WEBVIEW2_USER_DATA_FOLDER`。
  - 直接启动 `deskdive-gui.exe` 若怀疑启动即崩（release 无控制台），用 `Start-Process -RedirectStandardError <log> -RedirectStandardOutput <log2> -PassThru` 捕获 Rust panic 文本。
  - 前端 HMR 开发可用 `cd gui; npm run tauri dev`（官方 CLI 处理 devUrl 与热更新），日常验证直接 `npm run build` + `cargo build` 即可。

### 7.3 用户数据保护红线

- 这台机器上的用户配置与私有密钥文件位置：
  - `C:\Users\SweptE\.config\deskdive\deskdive.toml`（原本 `brain = "disabled"`、`ui.locale` 现设为 `"zh-CN"`）
  - `C:\Users\SweptE\.config\deskdive\env`（**用户原有 `DEEPSEEK_API_KEY` 和 `OPENAI_API_KEY` 两个条目！**）
- 做配置写入、密钥增删测试时，请**只清理你自己创建的 `DESKDIVE_KEY_TEST*` 槽位**，绝不执行 `Remove-Item` 删除整个 `env` 文件，也不要打印这些密钥的真实值到屏幕/日志。
- 若临时改了 `execution_mode` 等字段做测试，测完恢复原值。关闭测试 GUI 时只按精确 PID 结束，不要误杀用户其他应用。

---

## 8. 下一步可以继续做的工作（按优先级建议）

1. **真实模型回合端到端验证（最高优先级）**：
   - 目前未消耗用户真实 API Key 跑完整的 Brain 对话。用户 `env` 里已有 `DEEPSEEK_API_KEY`（或让用户在 GUI 里直接粘贴新 Key 保存）。可在用户同意后：添加 DeepSeek 供应商（填入 Key）→ 绑定 Brain → 重启守护进程 → 在工作台发一条简单指令（如「打开记事本并输入你好」），验证：
     - `session_events` 里的 `kind: "text"`（来自 `BrainEvent::TextDelta`）能否实时拼成完整助手回复（文本型模型流式输出时观察打字机平滑度；若某些模型只返回工具调用而不发 `TextDelta`，气泡会显示「操作已执行完成（该模型未返回额外文字说明）」，这是预留的正常文案，但可进一步从 telemetry / history 补充步骤摘要展示）。
     - `step_confirm` 模式下原生 HUD 确认卡片与 GUI 横幅提示配合是否顺畅。
   - 注意 DeepSeek `deepseek-chat` 默认视觉能力有限：DeskDive 对截图的支持取决于具体模型/协议（Brain 回合会发送文本和屏幕截图，非视觉模型可能忽略图片或报错）。若用纯文本 DeepSeek 实测遇到视觉限制，可建议用 Gemini Live / Gemini HTTP / Qwen Omni / 智谱 GLM-4V 等支持视觉的模型。
2. **密钥保存后自动生效体验**：目前改完模型或密钥后提示用户点「重启守护进程」按钮。可加一个「保存并立即重启守护进程生效」复选框（默认勾选），直接调已有的 `restartDaemon()`，进一步减少用户操作步骤。
3. **无 `TextDelta` 时的动作步骤可视化**：在 `session_events` 的 `state` 之外，可考虑给守护进程 `session_events` 增加工具执行进度事件（或定时读取 `JsonlLedger` 的 `history_records` 差量），在对话气泡下方以时间线展示「移动鼠标 → 点击 (x,y) → 输入文字」的实时动作流。
4. **语音交互增强**：接入 Gemini Live / Qwen Omni（`speech = "passthrough"`）后，HUD 与原生音频采集负责麦克风输入；GUI 目前只有「麦克风静音」开关（`muted` 仅运行时内存生效不落盘），可以增加语音唤醒开关展示与麦克风设备状态显示（`DaemonStatus.voice_device` 已包含在状态 JSON 中，未在前端详细展开）。
5. **跨平台支持完善**：代码已用 `#[cfg]` 隔离 Windows 专有逻辑（`open_path` 支持 `explorer/open/xdg-open`），但只在 Windows 验证过。macOS 上注意原版 `deskdive` 需要 AppKit 主线程运行（`main.rs` 的 `needs_appkit`），`daemon start` 由子进程 `deskdive` 自己处理；Linux 需要 WebKitGTK 依赖。
6. **代码整洁**：`src-tauri/src/main.rs` 已增长到约 1400+ 行，功能稳定后可按领域拆成 `src-tauri/src/commands/{session,config,keys,memory,diag}.rs` 模块（注意保持 `#[tauri::command]` 与 `invoke_handler!` 注册一致，命令名不变前端无需改）。
7. **上游同步**：用 `git fetch upstream` 拉取 `lymvista/DeskDive` 更新，重点留意 `src/daemon/server.rs`（我们在 `Resident` 与 `new_with_options` 加了字段和桥接代码）、`src/daemon/ipc.rs`、`src/cli/mod.rs` 与 `src/main.rs` 的合并冲突。合并后务必重新跑第 7.1 节的测试基线。
