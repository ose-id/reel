//! Alat bantu integration test: menjalankan FFmpeg sungguhan dan memeriksa hasilnya.
#![allow(dead_code)] // Tiap file test memakai sebagian fungsi.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use reel_lib::media::tools::Tools;
use reel_lib::model::{
    AudioFormat, ConvertOptions, JobStatus, JobUpdate, Locale, OutputKind, QueueItem, QueueSummary,
    StartQueueRequest, VideoFormat, VideoQuality, VideoResolution,
};
use reel_lib::queue::QueueRunner;
use serde_json::Value;
use sha2::{Digest, Sha256};

pub fn tools() -> Tools {
    let tools = Tools::local();
    assert!(
        tools.ffmpeg.is_file(),
        "jalankan `bun run prepare:ffmpeg` dulu"
    );
    tools
}

/// Folder kosong dengan spasi dan karakter non-ASCII, di bawah target/ (tidak mengotori TEMP).
pub fn work_dir(name: &str) -> PathBuf {
    let dir = Path::new(env!("CARGO_TARGET_TMPDIR"))
        .join("folder uji spasi ñ 日本語")
        .join(name);
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}

pub fn path_string(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

fn output_of(binary: &Path, args: &[&str]) -> std::process::Output {
    let output = Command::new(binary).args(args).output().unwrap();
    assert!(
        output.status.success(),
        "{args:?}: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    output
}

/// Jalankan ffmpeg untuk membuat file uji.
pub fn ffmpeg(args: &[&str]) {
    let mut full = vec!["-hide_banner", "-v", "error", "-y"];
    full.extend_from_slice(args);
    output_of(&tools().ffmpeg, &full);
}

pub fn ffmpeg_stdout(args: &[&str]) -> String {
    String::from_utf8_lossy(&output_of(&tools().ffmpeg, args).stdout).into_owned()
}

pub fn inspect(path: &Path) -> Value {
    let path = path_string(path);
    let args = [
        "-v",
        "error",
        "-show_streams",
        "-show_format",
        "-of",
        "json",
        &path,
    ];
    serde_json::from_slice(&output_of(&tools().ffprobe, &args).stdout).unwrap()
}

/// Stream pertama dengan jenis itu ("video" / "audio"), atau `Value::Null`.
pub fn stream(info: &Value, kind: &str) -> Value {
    info["streams"]
        .as_array()
        .unwrap()
        .iter()
        .find(|s| s["codec_type"] == kind)
        .cloned()
        .unwrap_or(Value::Null)
}

pub fn duration(info: &Value) -> f64 {
    info["format"]["duration"]
        .as_str()
        .unwrap()
        .parse()
        .unwrap()
}

/// Decode seluruh file; `-xerror` gagal pada satu error decode pun (file korup).
pub fn assert_decodes_cleanly(path: &Path) {
    output_of(
        &tools().ffmpeg,
        &[
            "-hide_banner",
            "-v",
            "error",
            "-xerror",
            "-i",
            &path_string(path),
            "-f",
            "null",
            "-",
        ],
    );
}

/// Waktu tampil tiap frame harus terus naik: timestamp rusak tidak membuat decode gagal,
/// tetapi membuat gambar tersendat.
pub fn assert_frames_in_order(path: &Path) {
    let path = path_string(path);
    let args = [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "frame=best_effort_timestamp_time",
        "-of",
        "csv=p=0",
        &path,
    ];
    let output = output_of(&tools().ffprobe, &args);
    let times: Vec<f64> = String::from_utf8_lossy(&output.stdout)
        .lines()
        .filter_map(|line| line.trim().trim_end_matches(',').parse().ok())
        .collect();
    assert!(times.len() > 10, "hanya {} frame di {path}", times.len());
    assert!(
        times.windows(2).all(|pair| pair[1] > pair[0]),
        "urutan frame rusak: {path}"
    );
}

/// Jumlah frame (interlaced, progresif) menurut filter idet.
pub fn interlace_stats(path: &Path) -> (u32, u32) {
    let args = [
        "-hide_banner",
        "-i",
        &path_string(path),
        "-vf",
        "idet",
        "-an",
        "-f",
        "null",
        "-",
    ];
    let stderr = String::from_utf8_lossy(&output_of(&tools().ffmpeg, &args).stderr).into_owned();
    // idet mencetak ringkasan dua kali; yang terakhir berisi hitungan sebenarnya.
    let line = stderr
        .lines()
        .rfind(|line| line.contains("Multi frame detection"))
        .unwrap();
    let count = |label: &str| -> u32 {
        let rest = line
            .split_once(&format!("{label}:"))
            .unwrap()
            .1
            .trim_start();
        rest.split_whitespace().next().unwrap().parse().unwrap()
    };
    (count("TFF") + count("BFF"), count("Progressive"))
}

pub fn sha256(path: &Path) -> Vec<u8> {
    Sha256::digest(fs::read(path).unwrap()).to_vec()
}

/// Semua file di bawah `dir`, rekursif.
pub fn files_under(dir: &Path) -> Vec<PathBuf> {
    let mut files = Vec::new();
    for path in fs::read_dir(dir)
        .unwrap()
        .map(|entry| entry.unwrap().path())
    {
        if path.is_dir() {
            files.extend(files_under(&path))
        } else {
            files.push(path)
        }
    }
    files.sort();
    files
}

pub fn audio_options(format: AudioFormat, output_dir: Option<&Path>) -> ConvertOptions {
    ConvertOptions {
        kind: OutputKind::Audio,
        format,
        bitrate: 192,
        video_format: VideoFormat::H264,
        video_quality: VideoQuality::Balanced,
        video_resolution: VideoResolution::Source,
        wav_depth: Default::default(),
        track_mode: Default::default(),
        video_depth: Default::default(),
        double_rate: false,
        screen_fit: Default::default(),
        screen_width: 1920,
        screen_height: 1080,
        loudness: Default::default(),
        use_gpu: false,
        save_report: false,
        output_dir: output_dir.map(path_string),
    }
}

pub fn video_options(format: VideoFormat, output_dir: Option<&Path>) -> ConvertOptions {
    ConvertOptions {
        kind: OutputKind::Video,
        video_format: format,
        ..audio_options(AudioFormat::Mp3, output_dir)
    }
}

pub fn request(inputs: &[&Path], options: ConvertOptions) -> StartQueueRequest {
    let items = inputs
        .iter()
        .enumerate()
        .map(|(i, path)| QueueItem {
            id: i.to_string(),
            path: path_string(path),
            parts: Vec::new(),
            tracks: Vec::new(),
        })
        .collect();
    StartQueueRequest {
        items,
        options,
        locale: Locale::En,
    }
}

/// Jalankan antrian dan kumpulkan semua update.
pub async fn run_queue(
    inputs: &[&Path],
    options: ConvertOptions,
) -> (QueueSummary, Vec<JobUpdate>) {
    let mut updates = Vec::new();
    let summary = QueueRunner::default()
        .run(&tools(), &request(inputs, options), |update| {
            updates.push(update)
        })
        .await
        .unwrap();
    (summary, updates)
}

/// Update terakhir tiap item.
pub fn finals(updates: &[JobUpdate]) -> Vec<JobUpdate> {
    let mut finals: Vec<JobUpdate> = Vec::new();
    for update in updates {
        match finals.iter_mut().find(|f| f.id == update.id) {
            Some(existing) => *existing = update.clone(),
            None => finals.push(update.clone()),
        }
    }
    finals
}

/// Konversi satu file ke folder baru; pastikan sukses, utuh, sumber tidak berubah, tanpa `.part`.
pub async fn convert_one(
    input: &Path,
    name: &str,
    mut options: ConvertOptions,
) -> (JobUpdate, PathBuf) {
    let dir = work_dir(name);
    options.output_dir = Some(path_string(&dir));
    let before = sha256(input);
    let (_, updates) = run_queue(&[input], options).await;
    let last = updates.last().unwrap().clone();
    assert_eq!(last.error, None);
    assert_eq!(last.status, JobStatus::Done);
    let output = PathBuf::from(last.output_path.clone().unwrap());
    assert_eq!(last.output_size, Some(fs::metadata(&output).unwrap().len()));
    assert_decodes_cleanly(&output);
    assert_eq!(sha256(input), before, "sumber berubah");
    assert_eq!(files_under(&dir), vec![output.clone()]);
    (last, output)
}
