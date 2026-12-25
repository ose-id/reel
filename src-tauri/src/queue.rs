//! Antrian: memeriksa file yang ditambahkan dan menjalankan konversi satu per satu.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tokio_util::sync::CancellationToken;

use crate::error::{AppError, Result};
use crate::jobs::{Job, JobResult};
use crate::media::probe;
use crate::media::tools::Tools;
use crate::media::tracks::SelectedTrack;
use crate::model::{
    ConvertOptions, JobStatus, JobUpdate, Message, ProbeResult, ProbedFile, QueueItem,
    QueueSummary, RejectedFile, StartQueueRequest,
};
use crate::report::{self, ReportRow};
use crate::validate;

const PROGRESS_THROTTLE: Duration = Duration::from_millis(100);
const MAX_PARALLEL_PROBES: usize = 8;

fn file_name(path: &str) -> String {
    Path::new(path)
        .file_name()
        .map_or_else(|| path.into(), |name| name.to_string_lossy().into_owned())
}

async fn probe_file(tools: &Tools, path: &str) -> Result<ProbedFile> {
    let file = validate::input_file(path)?;
    let info = probe::probe(tools, &file, &CancellationToken::new()).await?;
    if !info.has_audio && info.video.is_none() {
        return Err(Message::NoMediaStreams.into());
    }
    Ok(ProbedFile {
        path: path.into(),
        name: file_name(path),
        size: std::fs::metadata(&file)?.len(),
        duration: info.duration,
        has_audio: info.has_audio,
        audio: info.audio,
        audio_tracks: info.audio_tracks,
        video: info.video,
        start_time: info.start_time,
    })
}

/// Cek tiap file: ekstensi didukung, bisa dibaca ffprobe, dan punya trek video atau audio.
pub async fn probe_files(tools: &Tools, paths: &[String]) -> Result<ProbeResult> {
    validate::path_list(paths)?;
    let mut result = ProbeResult::default();
    // Beberapa ffprobe sekaligus, supaya ribuan file tidak dibaca satu-satu. Urutan tetap.
    let limit =
        std::thread::available_parallelism().map_or(4, |n| n.get().min(MAX_PARALLEL_PROBES));
    for chunk in paths.chunks(limit) {
        let probes: Vec<_> = chunk
            .iter()
            .map(|path| {
                let (tools, path) = (tools.clone(), path.clone());
                tokio::spawn(async move { probe_file(&tools, &path).await })
            })
            .collect();
        for (path, probe) in chunk.iter().zip(probes) {
            match probe.await.expect("task probe panik") {
                Ok(file) => result.accepted.push(file),
                Err(err) => result.rejected.push(RejectedFile {
                    name: file_name(path),
                    reason: err.message(),
                }),
            }
        }
    }
    Ok(result)
}

/// Menjalankan antrian secara berurutan. Hanya satu antrian pada satu waktu.
#[derive(Default)]
pub struct QueueRunner {
    /// Dipegang selama antrian berjalan.
    running: tokio::sync::Mutex<()>,
    cancel: Mutex<CancellationToken>,
}

impl QueueRunner {
    pub fn is_running(&self) -> bool {
        self.running.try_lock().is_err()
    }

    /// Selesai ketika tidak ada antrian yang berjalan (file `.part` sudah dibersihkan).
    pub async fn wait_idle(&self) {
        drop(self.running.lock().await);
    }

    /// Hentikan proses yang sedang berjalan dan batalkan sisa antrian.
    pub fn cancel(&self) {
        self.cancel.lock().expect("lock cancel").cancel();
    }

    pub async fn run(
        &self,
        tools: &Tools,
        request: &StartQueueRequest,
        mut emit: impl FnMut(JobUpdate) + Send,
    ) -> Result<QueueSummary> {
        validate::start_request(request)?;
        let _running = self
            .running
            .try_lock()
            .map_err(|_| AppError::from(Message::QueueBusy))?;
        let cancel = CancellationToken::new();
        *self.cancel.lock().expect("lock cancel") = cancel.clone();

        let mut summary = QueueSummary::default();
        let mut rows = Vec::new();
        for item in &request.items {
            let mut row = ReportRow {
                source: item.path.clone(),
                status: JobStatus::Cancelled,
                outputs: Vec::new(),
                size: 0,
                note: None,
                error: None,
            };
            if cancel.is_cancelled() {
                summary.cancelled += 1;
                emit(JobUpdate::new(&item.id, JobStatus::Cancelled, 0.0));
                rows.push(row);
                continue;
            }
            emit(JobUpdate::new(&item.id, JobStatus::Processing, 0.0));
            match run_item(tools, item, &request.options, &cancel, &mut emit).await {
                Ok((result, size)) => {
                    summary.succeeded += 1;
                    let first = &result.output_paths[0];
                    summary.last_output_dir =
                        first.parent().map(|dir| dir.to_string_lossy().into_owned());
                    let mut update = JobUpdate::new(&item.id, JobStatus::Done, 1.0);
                    update.output_path = Some(first.to_string_lossy().into_owned());
                    let count = result.output_paths.len() as u32;
                    update.output_count = (count > 1).then_some(count);
                    update.output_size = Some(size);
                    update.note = result.note.clone();
                    row.status = JobStatus::Done;
                    row.outputs = result.output_paths;
                    row.size = size;
                    row.note = result.note;
                    emit(update);
                }
                Err(_) if cancel.is_cancelled() => {
                    summary.cancelled += 1;
                    emit(JobUpdate::new(&item.id, JobStatus::Cancelled, 0.0));
                }
                Err(err) => {
                    summary.failed += 1;
                    let mut update = JobUpdate::new(&item.id, JobStatus::Failed, 0.0);
                    update.error = Some(err.message());
                    row.status = JobStatus::Failed;
                    row.error = Some(err.message());
                    emit(update);
                }
            }
            rows.push(row);
        }
        if request.options.save_report {
            // Laporan tambahan saja; hasil konversi tetap sah walau laporan gagal ditulis.
            summary.report_path = report_dir(request)
                .and_then(|dir| report::write(&dir, &rows).ok())
                .map(|path| path.to_string_lossy().into_owned());
        }
        Ok(summary)
    }
}

/// Folder output pilihan, atau folder file pertama.
fn report_dir(request: &StartQueueRequest) -> Option<PathBuf> {
    match &request.options.output_dir {
        Some(dir) => Some(PathBuf::from(dir)),
        None => Path::new(&request.items.first()?.path)
            .parent()
            .map(Path::to_path_buf),
    }
}

async fn run_item(
    tools: &Tools,
    item: &QueueItem,
    options: &ConvertOptions,
    cancel: &CancellationToken,
    emit: &mut (impl FnMut(JobUpdate) + Send),
) -> Result<(JobResult, u64)> {
    let input = validate::input_file(&item.path)?;
    // Info file di-probe ulang di sini; data dari webview tidak dipercaya.
    let mut info = probe::probe(tools, &input, cancel).await?;
    let mut parts = Vec::new();
    for part in &item.parts {
        let part = validate::input_file(part)?;
        info.duration += probe::probe(tools, &part, cancel).await?.duration;
        parts.push(part);
    }
    let tracks = item
        .tracks
        .iter()
        .map(|&index| {
            let track = info
                .audio_tracks
                .get(index as usize)
                .ok_or(Message::TrackNotFound)?;
            Ok(SelectedTrack {
                index,
                channels: track.channels,
                codec: track.codec.clone(),
            })
        })
        .collect::<Result<Vec<_>>>()?;

    let mut last_emit = Instant::now() - PROGRESS_THROTTLE;
    let mut on_progress = |progress: f64| {
        if progress < 1.0 && last_emit.elapsed() < PROGRESS_THROTTLE {
            return;
        }
        last_emit = Instant::now();
        emit(JobUpdate::new(&item.id, JobStatus::Processing, progress));
    };

    let job = Job {
        tools,
        input: &input,
        parts: &parts,
        info: &info,
        tracks: &tracks,
        options,
        cancel,
    };
    let result = job.run(&mut on_progress).await?;
    let mut size = 0;
    for path in &result.output_paths {
        size += std::fs::metadata(path)?.len();
    }
    Ok((result, size))
}
