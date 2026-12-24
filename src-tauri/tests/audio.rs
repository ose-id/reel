//! Video → audio dengan FFmpeg sungguhan. Setiap hasil di-decode penuh.

mod common;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use common::*;
use reel_lib::model::Message;
use reel_lib::model::{AudioFormat, JobStatus, OutputKind};
use reel_lib::queue::{self, QueueRunner};

struct Samples {
    mp4: PathBuf,
    mkv: PathBuf,
    silent: PathBuf,
    long: PathBuf,
    corrupt: PathBuf,
    not_video: PathBuf,
    stereo48: PathBuf,
    surround96: PathBuf,
    mono_titled: PathBuf,
}

/// Video kecil: testsrc + audio dari `audio` (filter lavfi).
fn make_video(path: &Path, seconds: u32, audio: Option<&str>, audio_codec: &[&str]) {
    let video = format!("testsrc=duration={seconds}:size=160x90:rate=5");
    let out = path_string(path);
    let mut args = vec!["-f", "lavfi", "-i", video.as_str()];
    if let Some(audio) = audio {
        args.extend(["-f", "lavfi", "-i", audio]);
    }
    args.extend(["-c:v", "libx264", "-pix_fmt", "yuv420p"]);
    args.extend_from_slice(audio_codec);
    args.extend(["-shortest", out.as_str()]);
    ffmpeg(&args);
}

fn samples() -> &'static Samples {
    static SAMPLES: OnceLock<Samples> = OnceLock::new();
    SAMPLES.get_or_init(|| {
        let dir = work_dir("sampel audio");
        let s = Samples {
            mp4: dir.join("video uji (asli).mp4"),
            mkv: dir.join("rekaman é.mkv"),
            silent: dir.join("tanpa suara.mp4"),
            long: dir.join("panjang.mp4"),
            corrupt: dir.join("rusak.mp4"),
            not_video: dir.join("bukan video.mp3"),
            stereo48: dir.join("stereo 48k.mp4"),
            surround96: dir.join("5.1 96k.mkv"),
            mono_titled: dir.join("mono judul.mp4"),
        };
        let stereo = |seconds: u32| {
            format!("sine=frequency=440:duration={seconds},aformat=channel_layouts=stereo")
        };
        make_video(&s.mp4, 5, Some(&stereo(5)), &["-c:a", "aac"]);
        make_video(&s.mkv, 5, Some(&stereo(5)), &["-c:a", "aac"]);
        make_video(&s.silent, 2, None, &[]);
        make_video(&s.long, 600, Some(&stereo(600)), &["-c:a", "aac"]);
        make_video(
            &s.stereo48,
            3,
            Some("sine=f=440:d=3:r=48000,aformat=channel_layouts=stereo"),
            &["-c:a", "aac"],
        );
        let surround = "sine=f=300:d=3:r=96000,aformat=channel_layouts=5.1";
        make_video(&s.surround96, 3, Some(surround), &["-c:a", "pcm_s24le"]);
        let titled = ["-c:a", "aac", "-metadata", "title=Lagu ñ 日本"];
        make_video(&s.mono_titled, 3, Some("sine=f=500:d=3:r=44100"), &titled);
        fs::write(&s.corrupt, "ini bukan video").unwrap();
        fs::write(&s.not_video, "x").unwrap();
        s
    })
}

#[tokio::test(flavor = "multi_thread")]
async fn setiap_format_audio_utuh() {
    let cases = [
        (AudioFormat::Mp3, "mp3", "mp3"),
        (AudioFormat::M4a, "m4a", "aac"),
        (AudioFormat::Wav, "wav", "pcm_s16le"),
        (AudioFormat::Flac, "flac", "flac"),
    ];
    let mut sizes = Vec::new();
    for (format, extension, codec) in cases {
        let (last, output) = convert_one(
            &samples().mp4,
            &format!("out {extension}"),
            audio_options(format, None),
        )
        .await;
        assert_eq!(
            output.file_name().unwrap().to_str().unwrap(),
            format!("video uji (asli).{extension}")
        );
        let info = inspect(&output);
        assert!((duration(&info) - 5.0).abs() <= 1.0, "{extension}");
        assert_eq!(info["streams"].as_array().unwrap().len(), 1);
        assert_eq!(stream(&info, "audio")["codec_name"], codec);
        sizes.push(last.output_size.unwrap());
    }
    let [mp3, _, wav, flac] = sizes[..] else {
        panic!()
    };
    assert!(wav > flac && wav > mp3 * 5, "{sizes:?}");
}

#[tokio::test(flavor = "multi_thread")]
async fn mkv_dan_tidak_pernah_menimpa() {
    let dir = work_dir("out nama");
    let (_, updates) = run_queue(
        &[&samples().mkv],
        audio_options(AudioFormat::Wav, Some(&dir)),
    )
    .await;
    assert_eq!(updates.last().unwrap().status, JobStatus::Done);
    assert!(dir.join("rekaman é.wav").is_file());

    for expected in [
        "video uji (asli).mp3",
        "video uji (asli) (1).mp3",
        "video uji (asli) (2).mp3",
    ] {
        let (_, updates) = run_queue(
            &[&samples().mp4],
            audio_options(AudioFormat::Mp3, Some(&dir)),
        )
        .await;
        assert_eq!(
            updates.last().unwrap().output_path,
            Some(path_string(&dir.join(expected)))
        );
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn nama_dipakai_program_lain_di_tengah_konversi() {
    let dir = work_dir("out bentrok");
    let desired = dir.join("video uji (asli).mp3");
    let mut updates = Vec::new();
    QueueRunner::default()
        .run(
            &tools(),
            &request(
                &[&samples().mp4],
                audio_options(AudioFormat::Mp3, Some(&dir)),
            ),
            |update| {
                if update.progress > 0.0 && !desired.exists() {
                    fs::write(&desired, "milik pengguna").unwrap();
                }
                updates.push(update);
            },
        )
        .await
        .unwrap();
    let last = updates.last().unwrap();
    assert_eq!(last.status, JobStatus::Done);
    assert_eq!(
        last.output_path,
        Some(path_string(&dir.join("video uji (asli) (1).mp3")))
    );
    assert_eq!(fs::read_to_string(&desired).unwrap(), "milik pengguna");
    assert_decodes_cleanly(&dir.join("video uji (asli) (1).mp3"));
}

#[tokio::test(flavor = "multi_thread")]
async fn tiga_puluh_file_dengan_nama_sama() {
    let dir = work_dir("out banyak");
    // 3 folder berisi nama file yang sama → klip.m4a, klip (1).m4a, klip (2).m4a.
    let inputs: Vec<PathBuf> = (0..30)
        .map(|i| {
            let folder = work_dir(&format!("banyak {i}"));
            let path = folder.join(if i < 3 {
                "klip.mp4".into()
            } else {
                format!("klip {i}.mp4")
            });
            fs::copy(&samples().mp4, &path).unwrap();
            path
        })
        .collect();
    let refs: Vec<&Path> = inputs.iter().map(PathBuf::as_path).collect();
    let (summary, _) = run_queue(&refs, audio_options(AudioFormat::M4a, Some(&dir))).await;
    assert_eq!(
        (summary.succeeded, summary.failed, summary.cancelled),
        (30, 0, 0)
    );

    let outputs = files_under(&dir);
    assert_eq!(outputs.len(), 30);
    for name in ["klip.m4a", "klip (1).m4a", "klip (2).m4a"] {
        assert!(dir.join(name).is_file(), "{name}");
    }
    for output in outputs {
        assert!((duration(&inspect(&output)) - 5.0).abs() <= 1.0);
        assert_decodes_cleanly(&output);
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn file_rusak_tidak_menghentikan_antrian() {
    let dir = work_dir("out rusak");
    let inputs: [&Path; 2] = [&samples().corrupt, &samples().mp4];
    let (summary, updates) = run_queue(&inputs, audio_options(AudioFormat::Mp3, Some(&dir))).await;
    assert_eq!((summary.succeeded, summary.failed), (1, 1));
    let failed = updates
        .iter()
        .position(|u| u.id == "0" && u.status == JobStatus::Failed)
        .unwrap();
    assert!(updates[failed].error.is_some());
    let next_started = updates.iter().position(|u| u.id == "1").unwrap();
    assert!(
        next_started > failed,
        "item kedua mulai setelah item pertama selesai"
    );
    assert_eq!(files_under(&dir), vec![dir.join("video uji (asli).mp3")]);
}

#[tokio::test(flavor = "multi_thread")]
async fn batal_tidak_meninggalkan_file() {
    let dir = work_dir("out batal");
    let runner = QueueRunner::default();
    let inputs: [&Path; 2] = [&samples().long, &samples().mp4];
    let mut updates = Vec::new();
    let summary = runner
        .run(
            &tools(),
            &request(&inputs, audio_options(AudioFormat::Flac, Some(&dir))),
            |update| {
                if update.id == "0"
                    && update.status == JobStatus::Processing
                    && update.progress > 0.0
                {
                    runner.cancel();
                }
                updates.push(update);
            },
        )
        .await
        .unwrap();
    assert_eq!(
        (summary.succeeded, summary.failed, summary.cancelled),
        (0, 0, 2)
    );
    let cancelled: Vec<&str> = updates
        .iter()
        .filter(|u| u.status == JobStatus::Cancelled)
        .map(|u| u.id.as_str())
        .collect();
    assert_eq!(cancelled, ["0", "1"]);
    assert_eq!(files_under(&dir), Vec::<PathBuf>::new());
    assert!(!runner.is_running());
}

#[tokio::test(flavor = "multi_thread")]
async fn probe_menolak_yang_bukan_video() {
    let s = samples();
    let paths: Vec<String> = [&s.mp4, &s.not_video, &s.silent, &s.corrupt]
        .map(|p| path_string(p))
        .into();
    let result = queue::probe_files(&tools(), &paths).await.unwrap();
    let accepted: Vec<(&str, bool)> = result
        .accepted
        .iter()
        .map(|f| (f.path.as_str(), f.has_audio))
        .collect();
    assert_eq!(
        accepted,
        [(paths[0].as_str(), true), (paths[2].as_str(), false)]
    );
    assert!((result.accepted[0].duration - 5.0).abs() <= 1.0);
    let rejected: Vec<&str> = result.rejected.iter().map(|r| r.name.as_str()).collect();
    assert_eq!(rejected, ["bukan video.mp3", "rusak.mp4"]);
    assert!(matches!(
        result.rejected[0].reason,
        Message::UnsupportedFile { .. }
    ));
}

#[tokio::test(flavor = "multi_thread")]
async fn video_tanpa_audio_ke_format_audio() {
    let dir = work_dir("out tanpa audio");
    let (_, updates) = run_queue(
        &[&samples().silent],
        audio_options(AudioFormat::Mp3, Some(&dir)),
    )
    .await;
    let last = updates.last().unwrap();
    assert_eq!(last.status, JobStatus::Failed);
    assert_eq!(last.error, Some(Message::NoAudioTrack));
    assert!(files_under(&dir).is_empty());
}

struct Wav {
    format_tag: u16,
    channels: u16,
    sample_rate: u32,
    bits: u16,
    data: Vec<u8>,
}

/// Header harus bentuk standar 44 byte: RIFF, fmt (PCM), lalu langsung data.
fn read_canonical_wav(path: &Path) -> Wav {
    let bytes = fs::read(path).unwrap();
    let u16_at = |i: usize| u16::from_le_bytes(bytes[i..i + 2].try_into().unwrap());
    let u32_at = |i: usize| u32::from_le_bytes(bytes[i..i + 4].try_into().unwrap());
    assert_eq!(&bytes[0..4], b"RIFF");
    assert_eq!(u32_at(4) as usize, bytes.len() - 8);
    assert_eq!(&bytes[8..16], b"WAVEfmt ");
    assert_eq!(u32_at(16), 16);
    assert_eq!(&bytes[36..40], b"data");
    assert_eq!(u32_at(40) as usize, bytes.len() - 44);
    assert_eq!(u16_at(32), u16_at(22) * u16_at(34) / 8);
    Wav {
        format_tag: u16_at(20),
        channels: u16_at(22),
        sample_rate: u32_at(24),
        bits: u16_at(34),
        data: bytes[44..].into(),
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn wav_standar() {
    let s = samples();
    let (_, output) = convert_one(
        &s.stereo48,
        "wav stereo",
        audio_options(AudioFormat::Wav, None),
    )
    .await;
    let wav = read_canonical_wav(&output);
    assert_eq!(
        (wav.format_tag, wav.channels, wav.sample_rate, wav.bits),
        (1, 2, 48_000, 16)
    );
    // Isi audio sama persis dengan decode langsung ffmpeg.
    let reference = work_dir("wav referensi").join("referensi.raw");
    ffmpeg(&[
        "-i",
        &path_string(&s.stereo48),
        "-map",
        "0:a:0",
        "-f",
        "s16le",
        &path_string(&reference),
    ]);
    assert_eq!(wav.data, fs::read(reference).unwrap());

    // 5.1 / 96 kHz / 24-bit → stereo 48 kHz 16-bit PCM biasa (bukan extensible).
    let (_, output) = convert_one(
        &s.surround96,
        "wav surround",
        audio_options(AudioFormat::Wav, None),
    )
    .await;
    let wav = read_canonical_wav(&output);
    assert_eq!(
        (wav.format_tag, wav.channels, wav.sample_rate, wav.bits),
        (1, 2, 48_000, 16)
    );
    assert!((wav.data.len() as f64 / (48_000.0 * 4.0) - 3.0).abs() < 0.1);

    // Mono tetap mono; judul non-ASCII tidak ditulis ke WAV (header tetap 44 byte).
    let (_, output) = convert_one(
        &s.mono_titled,
        "wav mono",
        audio_options(AudioFormat::Wav, None),
    )
    .await;
    let wav = read_canonical_wav(&output);
    assert_eq!((wav.channels, wav.sample_rate, wav.bits), (1, 44_100, 16));
    assert_eq!(
        audio_options(AudioFormat::Wav, None).kind,
        OutputKind::Audio
    );
}
