# Agent Quickstart — DeskDive (zh-CN GUI Fork)

**请先完整阅读 [`HANDOVER.zh-CN.md`](HANDOVER.zh-CN.md)**，里面有完整的架构地图、踩坑记录、API Key 独立存储设计、测试基线与用户数据保护红线。以下是最关键的速查摘要：

- 上游：`https://github.com/lymvista/DeskDive`；本 fork：`https://github.com/EvershotHead/DeskDive`。
- 结构：根目录是原版 Rust `deskdive` 库与 CLI（勿把 Tauri 依赖加进根 `Cargo.toml`）；`gui/` 是 **Tauri v2 + React 19 + Tailwind** 图形界面（`gui/src-tauri` 是独立 Cargo workspace，`tauri` 开启了 `custom-protocol` feature 以便裸跑 `cargo build` 也加载内嵌 `dist`）。
- 构建顺序：先 `cd gui && npm run build`（含 `tsc --noEmit`），再 `cargo build --release`（根包编 `deskdive.exe`，`gui/src-tauri` 编 `deskdive-gui.exe`）。Windows MSVC 编译前必须导入 `vcvars64.bat` 环境。本机访问 GitHub 需代理 `http://127.0.0.1:7890`（已配置在全局 git 与 `~/.cargo/config.toml`）。
- 密钥规则：GUI 中**不让用户填环境变量名**，只提供「API 密钥」输入框；后端 `save_provider` / `set_provider_api_key` 把每个供应商的密钥独立存到私有 `env` 文件的 `DESKDIVE_KEY_<NAME>` 槽位，且 `api_key_env` 与 `credential_name` 都指向该槽位。严禁删除用户在 `env` 里已有的 `DEEPSEEK_API_KEY`、`OPENAI_API_KEY`。
- 安全红线：高危 `Reviewing` 只能在原生 HUD 卡片本地物理确认，不可在 GUI 代批；放宽执行模式必须走「写本地 TOML + 重启守护进程」流程；不要往 `MsgKey` 加 key（上游测试硬编码 419 个）。
- 测试基线：`cargo test --locked --lib -- --test-threads=1`（291 过）、`cargo test --locked --test cli_suite`（27 过）、`cargo test --locked --test daemon_suite --test config_v04_suite --test tui_suite --test telemetry_i18n_suite`（90 过）。并行跑 `--lib` 压 Windows 原生 GDI 测试偶发 `0xc0000409`，单线程稳定。
- GUI 自动化测试：用 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--remote-debugging-port=9223"` 启动并配 `--config <临时测试.toml>`，再用 Node 原生 WebSocket 走 CDP（参考 `_build_tools/cdp.mjs` 与 `HANDOVER.zh-CN.md` 第 7 节）。**不要对 `deskdive-gui.exe` 调用 `cua.getApp`（授权超时被拒绝重试）。**
- Windows PowerShell 5.1 坑：含中文的 `.ps1` 必须带 UTF-8 BOM；`deskdive.toml` 写无 BOM UTF-8；GUI 子进程全部加 `CREATE_NO_WINDOW` 防黑窗闪烁。
