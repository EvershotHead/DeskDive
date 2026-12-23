# DeskDive 桌面图形工作台（Tauri v2 + React + Tailwind）

本目录是 DeskDive fork 中的现代化原生图形界面，替代原先难以使用的纯终端字符界面（TUI）作为主要交互入口。默认语言为**简体中文**，可在标题栏或设置中一键切换 English（同时联动原生 HUD 与终端控制台语言）。

| 首次运行三步中文向导 | 供应商预设模板 | 浅色主题工作台 |
| --- | --- | --- |
| ![新手向导](../assets/gui/onboarding-wizard.png) | ![供应商预设](../assets/gui/provider-modal.png) | ![浅色主题](../assets/gui/console-light.png) |

## 功能一览

- **实时工作台**：自然语言流式对话（打字机实时回复、执行耗时、结果状态徽章、错误详情）、预设场景快捷指令、四种执行模式切换（标准 / 逐步确认 / 模拟演练 / 仅作引导）、高危确认本地安全横幅提示、物理输入接管暂停与恢复、实时屏幕画面预览（自动排除 DeskDive 悬浮窗、显示器切换、指针位置标记、3 秒自动刷新）、步频与悬浮窗样式快捷调整、屏幕录屏一键开始/停止。
- **模型与路由**：Brain / Speech / Decide / Motor / Verify 五角色路由可视化绑定与模型覆盖；内置 DeepSeek、Gemini Live、通义千问 Omni、Gemini API、Kimi、智谱 GLM、OpenAI、Claude、本地 Ollama 与自定义 OpenAI 兼容端点预设；免密钥连通性探测（延迟与网络阶段中文诊断）；**直观的 API 密钥管理**——添加/编辑供应商时直接粘贴密钥即可，每个供应商独立槽位分别保存互不覆盖，界面完全不需要填写环境变量名；密钥通过标准输入写入 `~/.config/deskdive/env`（Windows 自动设置仅当前用户 SID 可读的 ACL，绝不走命令行参数）。
- **用量与记录**：Token / 估算美元与参考人民币费用统计、缓存命中与跳帧节省指标、每日 Token 趋势柱状图、按角色与模型明细、操作历史时间线、空间轨迹坐标可视化与一键屏幕视觉回放。
- **记忆库**：在线（守护进程同步）与离线（本地文件）双模读写、乐观版本并发保护、敏感密钥自动拦截提示。
- **智能体接入**：一键为 Claude Code、Codex、Cursor、OpenCode、Antigravity、GitHub Copilot 注册或移除 MCP 服务（只改 `deskdive` 条目，不动用户已有模型配置），提供三种手动配置模板复制，以及本地 ACP Uplink 任务下发、进度拉取与 Steer 追加指令。
- **诊断与日志**：本机环境自检（`self-check`）、完整路由诊断（`doctor`）、鉴权握手测试（`doctor --auth`），检查结果中文化展示；守护进程日志实时查看与系统路径管理。
- **偏好设置**：中英文联动、深浅色主题、执行模式与安全策略、九宫格可视化悬浮窗位置选择、缩放倍率与皮肤、录屏与截图目录、会话预算上限与模型超时、带结构与合法性校验及 `.bak` 自动备份的原生 TOML 编辑器。
- **新手三步配置向导**：首次使用或未配置模型供应商时自动弹出，全中文引导选择安全模式、模型预设、填入 API Key 并一键启动守护进程。

## 架构

```
gui/
├── src/                     # React 19 + TypeScript + Tailwind CSS 前端
│   ├── pages/               # 7 大功能页面 + 新手引导
│   ├── context/             # 全局状态、守护进程轮询、会话事件流聚合
│   ├── components/          # 标题栏、侧栏、通用 UI 组件
│   └── api.ts / i18n.tsx    # Tauri invoke 封装与中英文字典、错误码汉化
└── src-tauri/               # 独立 Cargo workspace（deskdive-gui 二进制）
    └── src/main.rs          # 直接复用 deskdive crate 的类型安全接口
```

`src-tauri` 中的后端直接依赖仓库根目录的 `deskdive` 库：

1. 通过 `LocalIpcClient` 连接常驻守护进程（Windows 命名管道 / Unix Socket，MessagePack IPC v2）完成状态轮询、发送指令、暂停/恢复/停止/重置、运行时设置、屏幕观察、记忆与 Uplink 操作。
2. 直接调用 `deskdive::config`（`AppConfig`、`ModelEdit`、`save_model_edit`、`save_runtime_settings_patch`、`MemoryStore` 等）与 `JsonlLedger` 读写配置、路由、记忆、用量与历史。
3. 对守护进程启动/停止/诊断等需要进程隔离的命令（`daemon start`、`doctor`、`self-check`、`connect`、`credential set --stdin`），通过同级目录的 `deskdive.exe` 子进程执行（Windows 下使用 `CREATE_NO_WINDOW` 避免黑色控制台窗口闪现）。

### 为 GUI 新增的核心侧增强（对上游向后兼容）

1. **`session_events` IPC**：守护进程在内存中维护容量 2000 的会话事件环形缓冲，订阅 `ControlHandle::events()` 广播，新增 `IpcRequest::SessionEvents { after_seq, limit }` 供 GUI 拉取增量流式文字（`TextDelta`）、状态变更与错误事件。不支持的旧守护进程会自动降级为终态展示，不影响兼容性。
2. **中文 IPC 错误消息**：当守护进程 locale 为 `zh-CN` 时，IPC `Error` 响应中的 `message` 返回自然中文描述（错误码 `code` 保持不变，机器协议完全不变）。
3. **`deskdive gui` 子命令**：启动与 `deskdive` 同目录的 `deskdive-gui`（也支持 `DESKDIVE_GUI_BIN` 环境变量指定路径），支持 `--config` 透传。
4. **托盘 / 快捷面板「打开控制台」**：若同级目录存在 `deskdive-gui` 则优先启动现代 GUI，否则回退到原终端 TUI。

> 后续开发者 / AI Agent 请先阅读根目录的 [HANDOVER.zh-CN.md](../HANDOVER.zh-CN.md) 与 [AGENTS.md](../AGENTS.md)。

## 构建与运行

前置条件：Rust 1.89+（Windows MSVC 工具链建议通过 `vcvars64.bat` 初始化环境），Node.js 20+，Windows 10/11 自带 WebView2 运行时。

```powershell
# 1. 构建前端静态资源
cd gui
npm install
npm run build

# 2. 编译 CLI 核心与 GUI（放在同一目录）
cd ..
# Windows MSVC 环境先执行 vcvars64.bat（或在开发者 PowerShell 中执行）
$env:CARGO_TARGET_DIR = "$PWD\target"
cargo build --release --locked --bin deskdive

cd gui\src-tauri
cargo build --release
```

编译完成后，以下两个文件位于同一目录 `target/release/`：

- `deskdive.exe`
- `deskdive-gui.exe`

运行方式任选其一：

- 直接双击 `deskdive-gui.exe`；
- 或在终端运行 `deskdive gui`（会自动拉起同目录的 `deskdive-gui.exe`）。

调试开发模式：

本仓库的 `src-tauri/Cargo.toml` 默认启用了 Tauri 的 `custom-protocol` feature，因此**直接用 `cargo build` / `cargo run`（无论 Debug 还是 Release）都会内嵌 `gui/dist/` 静态资源**，不依赖任何本地服务器。修改前端后只需重新执行 `npm run build` 再运行 `cargo build`（已配置 `rerun-if-changed=../dist` 自动触发重编）。

若希望前端热更新（HMR），可使用官方 Tauri CLI：

```powershell
cd gui
npm run tauri dev
```

> 注意：`cargo build` / `cargo run` 时请保证 `deskdive.exe` 与 `deskdive-gui.exe` 位于同一输出目录（例如统一设置 `CARGO_TARGET_DIR`），或通过环境变量 `DESKDIVE_BIN` 指向 `deskdive.exe`。
