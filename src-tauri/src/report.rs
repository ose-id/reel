//! Laporan CSV satu antrian: apa yang dikonversi, hasilnya, dan yang gagal.

use std::fs::OpenOptions;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

use crate::error::Result;
use crate::model::{JobStatus, Message};
use crate::paths::unique_output_path;

#[derive(Debug)]
pub struct ReportRow {
    pub source: String,
    pub status: JobStatus,
    pub outputs: Vec<PathBuf>,
    pub size: u64,
    pub note: Option<Message>,
    pub error: Option<Message>,
}

/// Kutip semua sel; nama file yang diawali `=`, `+`, `-`, atau `@` diberi apostrof agar
/// tidak dijalankan sebagai rumus oleh spreadsheet.
fn cell(value: &str) -> String {
    let safe = if value.starts_with(['=', '+', '-', '@']) {
        format!("'{value}")
    } else {
        value.to_string()
    };
    format!("\"{}\"", safe.replace('"', "\"\""))
}

fn code(message: &Option<Message>) -> String {
    message
        .as_ref()
        .and_then(|message| serde_json::to_value(message).ok())
        .and_then(|value| value["code"].as_str().map(str::to_owned))
        .unwrap_or_default()
}

fn csv(rows: &[ReportRow]) -> String {
    // BOM agar Excel membaca nama file non-Latin dengan benar.
    let mut text = String::from("\u{feff}source,status,output,files,size_bytes,note,error\r\n");
    for row in rows {
        let status = match row.status {
            JobStatus::Done => "done",
            JobStatus::Failed => "failed",
            _ => "cancelled",
        };
        let output = row
            .outputs
            .first()
            .map(|path| path.to_string_lossy().into_owned())
            .unwrap_or_default();
        let cells = [
            cell(&row.source),
            cell(status),
            cell(&output),
            row.outputs.len().to_string(),
            row.size.to_string(),
            cell(&code(&row.note)),
            cell(&code(&row.error)),
        ];
        text.push_str(&cells.join(","));
        text.push_str("\r\n");
    }
    text
}

/// Tulis `reel-report.csv` baru di `dir`; laporan lama tidak pernah ditimpa.
pub fn write(dir: &Path, rows: &[ReportRow]) -> Result<PathBuf> {
    loop {
        let path = unique_output_path(dir, "reel-report", ".csv");
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut file) => {
                file.write_all(csv(rows).as_bytes())?;
                return Ok(path);
            }
            Err(err) if err.kind() == ErrorKind::AlreadyExists => {}
            Err(err) => return Err(err.into()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn csv_aman_dan_tidak_menimpa() {
        let dir = tempfile::tempdir().unwrap();
        let rows = [ReportRow {
            source: "=cmd \"a\",b.mts".into(),
            status: JobStatus::Failed,
            outputs: Vec::new(),
            size: 0,
            note: None,
            error: Some(Message::DiskFull),
        }];
        let first = write(dir.path(), &rows).unwrap();
        let second = write(dir.path(), &rows).unwrap();
        assert_ne!(first, second);
        let text = std::fs::read_to_string(first).unwrap();
        assert!(text.contains("\"'=cmd \"\"a\"\",b.mts\",\"failed\""));
        assert!(text.trim_end().ends_with("\"diskFull\""));
    }
}
