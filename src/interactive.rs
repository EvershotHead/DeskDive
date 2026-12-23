use std::io::{self, BufRead, IsTerminal, Write};

use deskdive::{
    control::{CommandOutcome, ControlError, ControlHandle, SessionEvent, SessionState},
    daemon::IpcRequest,
    host::{Host, IpcHost},
    i18n::{I18nCatalog, Locale, MsgKey::*},
    ui_copy::HINT_DOUBLE_ESC,
};
use tokio::sync::mpsc;

use super::Error;

// A pending Tokio stdin read can keep runtime shutdown waiting for Enter
// after Stop or double-Escape. The console reader owns no session resources.
fn console() -> io::Result<mpsc::Receiver<io::Result<String>>> {
    let (tx, rx) = mpsc::channel(8);
    std::thread::Builder::new()
        .name("deskdive-stdin".into())
        .spawn(move || {
            for line in io::stdin().lock().lines() {
                let failed = line.is_err();
                if tx.blocking_send(line).is_err() || failed {
                    break;
                }
            }
        })?;
    Ok(rx)
}

fn show(state: SessionState, cause: Option<deskdive::control::PauseCause>, locale: Locale) {
    let key = match state {
        SessionState::Ready => StatusReady,
        SessionState::Listening => StatusListening,
        SessionState::Running => StatusRunning,
        SessionState::Paused => cause.map_or(StatusPaused, |cause| cause.message_key()),
        SessionState::Editing => StatusEditing,
        SessionState::Reviewing => StatusReviewing,
        SessionState::Terminated => StatusStopped,
    };
    eprintln!("{}", I18nCatalog::new(locale).text(key));
}

pub async fn run(
    control: &ControlHandle,
    prompt: Option<String>,
    locale: Locale,
) -> Result<(), Error> {
    let mut events = control.events().await?;
    let interactive = io::stdin().is_terminal();
    let mut lines = console()?;
    let initial = control.status().await?;
    let mut eof = false;
    let mut writing = false;
    let mut failed = false;
    let mut pending = false;
    if locale == Locale::ZhCn {
        eprintln!("请输入指令后按回车执行；输入 /resume 恢复会话，quit 退出。双击 Esc 急停。");
    } else {
        eprintln!("Type a command, /resume or quit. {HINT_DOUBLE_ESC}.");
    }
    show(initial.state, initial.pause_cause, locale);
    if initial.state == SessionState::Terminated {
        return Ok(());
    }
    if let Some(text) = prompt {
        control.command(text).await?;
        pending = matches!(
            control.status().await?.state,
            SessionState::Running | SessionState::Reviewing
        );
    }
    // Drain a command already accepted from stdin or --prompt. Continuous
    // voice input alone must never keep a closed terminal session running.
    while !eof || pending {
        tokio::select! {
            biased;
            event = events.recv() => match event? {
                SessionEvent::State(state) => {
                    if writing {
                        println!();
                        writing = false;
                    }
                    if state == SessionState::Paused {
                        let status = control.status().await?;
                        if status.state == state {
                            show(state, status.pause_cause, locale);
                        }
                    } else {
                        show(state, None, locale);
                    }
                    if state == SessionState::Terminated {
                        break;
                    }
                    if !matches!(state, SessionState::Running | SessionState::Reviewing) {
                        pending = false;
                    }
                }
                SessionEvent::Text(delta) => {
                    let mut stdout = io::stdout().lock();
                    stdout.write_all(delta.as_bytes())?;
                    stdout.flush()?;
                    writing = true;
                }
                SessionEvent::Error(reason) if !interactive => {
                    if let Ok(status) = control.status().await
                        && status.state == SessionState::Paused && status.pause_cause.is_some() {
                        show(status.state, status.pause_cause, locale);
                    }
                    return Err(reason.into());
                }
                SessionEvent::Error(reason) => {
                    eprintln!("{reason}");
                    failed = true;
                }
            },
            line = lines.recv(), if !eof => {
                let Some(line) = line else {
                    eof = true;
                    continue;
                };
                let line = line?;
                let text = line.trim();
                if text.is_empty() {
                    continue;
                }
                if text.eq_ignore_ascii_case("quit") || matches!(text, "/quit" | "/stop") {
                    // The operator has already seen any recoverable error.
                    if interactive {
                        failed = false;
                    }
                    break;
                }
                let reconnect = text == "/reconnect";
                let resume = text == "/resume";
                let result = if reconnect {
                    control.reconnect_monitor().await
                } else if resume {
                    control.resume().await
                } else {
                    control.command(line).await
                };
                match result {
                    Ok(()) => {
                        if reconnect {
                            if locale == Locale::ZhCn {
                                eprintln!("物理输入监听已重新连接。请在桌面移动或点击一次鼠标，然后输入 /resume 恢复。");
                            } else {
                                eprintln!("Physical input monitor reconnected. Press or move on desktop, then run /resume.");
                            }
                        } else {
                            if !resume {
                                pending = matches!(control.status().await?.state, SessionState::Running | SessionState::Reviewing);
                            }
                            failed = false;
                        }
                    }
                    Err(ControlError::Blocked(_)) if interactive => {
                        failed = true;
                        if locale == Locale::ZhCn {
                            eprintln!("监听断开时请用 /reconnect；暂停后请用 /resume；若正在等待确认，请先处理屏幕上的确认卡片。");
                        } else {
                            eprintln!("Use /reconnect if the monitor disconnected, /resume after a pause, or finish the current review.");
                        }
                    }
                    Err(ControlError::Model(deskdive::models::ModelError::Unavailable(reason))) if interactive => {
                        failed = true;
                        eprintln!("{reason}");
                    }
                    Err(ControlError::Desktop(e)) if interactive => {
                        failed = true;
                        if locale == Locale::ZhCn {
                            eprintln!("{e}。恢复物理输入连接后可尝试 /reconnect。");
                        } else {
                            eprintln!("{e}. Use /reconnect after restoring physical input.");
                        }
                    }
                    Err(error) => return Err(error.into()),
                }
            }
        }
    }
    if writing {
        println!();
    }
    if failed {
        return Err(if locale == Locale::ZhCn {
            "指令未能正常完成。".into()
        } else {
            "The command did not finish.".into()
        });
    }
    Ok(())
}

async fn show_attached(host: &IpcHost) -> Result<(), Error> {
    let status = host.daemon_status().await?;
    show(
        status.session.state,
        status.session.pause_cause,
        status.settings.locale,
    );
    Ok(())
}

async fn status_locale(host: &IpcHost) -> Locale {
    host.daemon_status()
        .await
        .map(|status| status.settings.locale)
        .unwrap_or_else(|_| Locale::detect_system())
}

/// IPC v2 returns a terminal acknowledgement per prompt. Closing the console
/// detaches without stopping the resident session.
pub async fn attached(host: &IpcHost, prompt: Option<String>) -> Result<(), Error> {
    let mut lines = console()?;
    let mut first = prompt;
    show_attached(host).await?;
    loop {
        let line = match first.take() {
            Some(prompt) => prompt,
            None => match lines.recv().await {
                Some(line) => line?,
                None => return Ok(()),
            },
        };
        match line.trim() {
            "" => continue,
            "/quit" => return Ok(()),
            text if text.eq_ignore_ascii_case("quit") => return Ok(()),
            "/stop" => return Ok(host.stop().await?),
            "/pause" => host.pause().await?,
            "/resume" => host.resume().await?,
            "/reconnect" => return Err("Reconnect the monitor at the resident desktop".into()),
            _ => {
                let locale = status_locale(host).await;
                let outcome = host.command(IpcRequest::Prompt { text: line }).await;
                let status = show_attached(host).await;
                match outcome? {
                    Some(CommandOutcome::Failed) => {
                        return Err(if locale == Locale::ZhCn {
                            "指令执行失败，请查看诊断日志了解详情。".into()
                        } else {
                            "Command failed".into()
                        });
                    }
                    Some(CommandOutcome::Cancelled | CommandOutcome::Stopped) => {
                        return Err(if locale == Locale::ZhCn {
                            "指令已取消或被停止。".into()
                        } else {
                            "Command cancelled".into()
                        });
                    }
                    Some(CommandOutcome::Planned) => {
                        eprintln!("{}", if locale == Locale::ZhCn { "已生成计划（未执行）" } else { "Planned" })
                    }
                    Some(CommandOutcome::AppliedUnverified) => {
                        eprintln!("{}", if locale == Locale::ZhCn { "已执行动作（未经结果验证）" } else { "Applied without verification" })
                    }
                    Some(CommandOutcome::Completed) | None => {}
                }
                status?;
                continue;
            }
        }
        show_attached(host).await?;
    }
}
