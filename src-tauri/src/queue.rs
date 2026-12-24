//! Antrian: memeriksa file yang ditambahkan dan menjalankan konversi satu per satu.

use std::path::Path;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tokio_util::sync::CancellationToken;

use crate::error::{AppError, Result};
use crate::jobs::{Job, JobResult};
use crate::media::probe;
use crate::media::tools::Tools;
use crate::model::{
    ConvertOptions, JobStatus, JobUpdate, Message, ProbeResult, ProbedFile, QueueItem,
    QueueSummary, RejectedFile, StartQueueRequest,
};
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
        video: info.video,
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
        for item in &request.items {
            if cancel.is_cancelled() {
                summary.cancelled += 1;
                emit(JobUpdate::new(&item.id, JobStatus::Cancelled, 0.0));
                continue;
            }
            emit(JobUpdate::new(&item.id, JobStatus::Processing, 0.0));
            match run_item(tools, item, &request.options, &cancel, &mut emit).await {
                Ok((result, size)) => {
                    summary.succeeded += 1;
                    summary.last_output_dir = result
                        .output_path
                        .parent()
                        .map(|dir| dir.to_string_lossy().into_owned());
                    let mut update = JobUpdate::new(&item.id, JobStatus::Done, 1.0);
                    update.output_path = Some(result.output_path.to_string_lossy().into_owned());
                    update.output_size = Some(size);
                    update.note = result.note;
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
                    emit(update);
                }
            }
        }
        Ok(summary)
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
    let info = probe::probe(tools, &input, cancel).await?;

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
        info: &info,
        options,
        cancel,
    };
    let result = job.run(&mut on_progress).await?;
    let size = std::fs::metadata(&result.output_path)?.len();
    Ok((result, size))
}
