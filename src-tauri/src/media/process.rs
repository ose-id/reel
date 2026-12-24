//! Menjalankan ffmpeg/ffprobe: argumen berupa array (tanpa shell) dan bisa dibatalkan.
//! Proses ikut mati jika aplikasi mati (lihat `process_job`).

use std::path::Path;
use std::process::Stdio;

use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
use tokio::process::{Child, Command};
use tokio_util::sync::CancellationToken;

use crate::error::{AppError, Result};
use crate::model::Message;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const STDERR_LIMIT: usize = 8_000;

fn spawn(binary: &Path, args: &[String]) -> Result<Child> {
    let mut command = Command::new(binary);
    command
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);
    command.spawn().map_err(|err| {
        let detail = format!("{}: {err}", binary.display());
        AppError::from(Message::ProcessStart { detail })
    })
}

/// Matikan dan tunggu sampai benar-benar keluar, agar file yang ditulisnya sudah dilepas.
async fn kill(child: &mut Child) {
    // Gagal mematikan hanya terjadi jika proses sudah selesai.
    let _ = child.kill().await;
}

/// Jalankan sampai selesai. Setiap baris stdout diberikan ke `on_line` (tidak ditampung,
/// hemat memori untuk konversi berjam-jam); stderr hanya disimpan ekornya untuk pesan error.
pub async fn run_lines(
    binary: &Path,
    args: &[String],
    cancel: &CancellationToken,
    mut on_line: impl FnMut(&str) + Send,
) -> Result<()> {
    if cancel.is_cancelled() {
        return Err(AppError::Cancelled);
    }
    let mut child = spawn(binary, args)?;
    let stdout = child.stdout.take().expect("stdout di-pipe");
    let mut stderr = child.stderr.take().expect("stderr di-pipe");

    let stderr_tail = tokio::spawn(async move {
        let mut tail = Vec::new();
        let mut chunk = [0_u8; 4096];
        while let Ok(read @ 1..) = stderr.read(&mut chunk).await {
            tail.extend_from_slice(&chunk[..read]);
            if tail.len() > STDERR_LIMIT {
                tail.drain(..tail.len() - STDERR_LIMIT);
            }
        }
        String::from_utf8_lossy(&tail).into_owned()
    });

    let mut reader = BufReader::new(stdout);
    let mut line = Vec::new();
    loop {
        tokio::select! {
            read = reader.read_until(b'\n', &mut line) => {
                if read? == 0 {
                    break;
                }
                on_line(String::from_utf8_lossy(&line).trim_end());
                line.clear();
            }
            () = cancel.cancelled() => {
                kill(&mut child).await;
                return Err(AppError::Cancelled);
            }
        }
    }

    let status = tokio::select! {
        status = child.wait() => Some(status?),
        () = cancel.cancelled() => None,
    };
    let Some(status) = status else {
        kill(&mut child).await;
        return Err(AppError::Cancelled);
    };
    if status.success() {
        return Ok(());
    }
    let stderr = stderr_tail.await.unwrap_or_default();
    Err(describe_error(&stderr, status.code()).into())
}

/// Jalankan dan kembalikan seluruh stdout (dipakai untuk JSON ffprobe).
pub async fn capture(binary: &Path, args: &[String], cancel: &CancellationToken) -> Result<String> {
    let mut output = String::new();
    run_lines(binary, args, cancel, |line| {
        output.push_str(line);
        output.push('\n');
    })
    .await?;
    Ok(output)
}

/// Ubah stderr ffmpeg menjadi pesan yang bisa dipahami pengguna.
pub fn describe_error(stderr: &str, code: Option<i32>) -> Message {
    let text = stderr.trim();
    let lower = text.to_lowercase();
    let known = [
        ("matches no streams", Message::NoAudioTrack),
        (
            "invalid data found when processing input",
            Message::CorruptMedia,
        ),
        ("no such file or directory", Message::FileNotFound),
        ("permission denied", Message::PermissionDenied),
        ("no space left on device", Message::DiskFull),
    ];
    if let Some((_, message)) = known.iter().find(|(pattern, _)| lower.contains(pattern)) {
        return message.clone();
    }
    let exit = code.map_or_else(|| "?".into(), |code| code.to_string());
    let lines: Vec<&str> = text.lines().filter(|line| !line.is_empty()).collect();
    let detail = lines[lines.len().saturating_sub(3)..].join(" | ");
    Message::FfmpegFailed { exit, detail }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pesan_error_ffmpeg() {
        assert_eq!(
            describe_error("Stream map '0:a:0' matches no streams.", Some(1)),
            Message::NoAudioTrack
        );
        let failed = |exit: &str, detail: &str| Message::FfmpegFailed {
            exit: exit.into(),
            detail: detail.into(),
        };
        assert_eq!(
            describe_error("blah\nsomething odd", Some(1)),
            failed("1", "blah | something odd")
        );
        assert_eq!(describe_error("", None), failed("?", ""));
    }
}
