//! Video → MP4 dengan rekaman tiruan kamera. Setiap hasil: decode penuh, urutan frame,
//! codec/ukuran/audio/durasi, sumber tidak berubah, tanpa `.part`.

mod common;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use common::*;
use reel_lib::model::Message;
use reel_lib::model::{JobStatus, JobUpdate, VideoFormat, VideoQuality, VideoResolution};
use reel_lib::queue::{self, QueueRunner};
use serde_json::Value;

struct Samples {
    /// AVCHD camcorder: H.264 1080i50 (field bergerak sungguhan) + AC-3 5.1.
    mts: PathBuf,
    /// iPhone: HEVC 10-bit HLG (HDR), direkam miring (rotasi 90°) + AAC.
    iphone: PathBuf,
    /// Camcorder DV: 720×576 anamorfik 16:9, interlaced BFF, PCM.
    dv: PathBuf,
    /// Camcorder JVC (MPEG-2 PS), ekstensi huruf besar.
    mod_: PathBuf,
    /// Rekaman layar lama tanpa audio.
    wmv: PathBuf,
    /// Kamera pro: MPEG-2 4:2:2 dalam MXF + PCM.
    mxf: PathBuf,
    /// H.264 4:4:4 dimensi ganjil.
    odd444: PathBuf,
    drone4k: PathBuf,
    /// Video HP biasa: H.264 (B-frame) + AAC.
    phone: PathBuf,
    /// H.264 ber-B-frame di AVI: disalin "sukses" tapi urutan frame salah, jadi harus di-encode.
    h264_avi: PathBuf,
}

impl Samples {
    fn all(&self) -> [&Path; 10] {
        [
            &self.mts,
            &self.iphone,
            &self.dv,
            &self.mod_,
            &self.wmv,
            &self.mxf,
            &self.odd444,
            &self.drone4k,
            &self.phone,
            &self.h264_avi,
        ]
    }
}

fn samples() -> &'static Samples {
    static SAMPLES: OnceLock<Samples> = OnceLock::new();
    SAMPLES.get_or_init(|| {
        let dir = work_dir("kamera ñ 日本");
        let s = Samples {
            mts: dir.join("00001 acara.MTS"),
            iphone: dir.join("IMG_0001 hdr.mov"),
            dv: dir.join("tape 1998.avi"),
            mod_: dir.join("MOV001.MOD"),
            wmv: dir.join("layar.wmv"),
            mxf: dir.join("A001C002.mxf"),
            odd444: dir.join("ganjil 444.mkv"),
            drone4k: dir.join("DJI_0001.mp4"),
            phone: dir.join("VID_2026.mp4"),
            h264_avi: dir.join("unduhan lama.avi"),
        };
        let upright = dir.join("iphone tanpa rotasi.mov");
        let lavfi = |video: &str, audio: Option<&str>, encode: &[&str], out: &Path| {
            let out = path_string(out);
            let mut args = vec!["-f", "lavfi", "-i", video];
            if let Some(audio) = audio {
                args.extend(["-f", "lavfi", "-i", audio]);
            }
            args.extend_from_slice(encode);
            args.push(out.as_str());
            ffmpeg(&args);
        };
        std::thread::scope(|scope| {
            scope.spawn(|| {
                lavfi(
                    "testsrc2=s=1920x1080:r=50:d=3,tinterlace=mode=interleave_top,setfield=tff",
                    Some("sine=f=440:r=48000:d=3,aformat=channel_layouts=5.1"),
                    &["-c:v", "libx264", "-preset", "ultrafast", "-flags", "+ilme+ildct", "-x264-params", "tff=1",
                      "-pix_fmt", "yuv420p", "-c:a", "ac3", "-b:a", "384k", "-f", "mpegts"],
                    &s.mts,
                );
            });
            scope.spawn(|| {
                lavfi(
                    "testsrc2=s=1920x1080:r=30:d=3",
                    Some("sine=d=3"),
                    &["-vf", "format=yuv420p10le", "-c:v", "libx265", "-preset", "ultrafast", "-x265-params",
                      "colorprim=bt2020:transfer=arib-std-b67:colormatrix=bt2020nc:log-level=error",
                      "-color_primaries", "bt2020", "-color_trc", "arib-std-b67", "-colorspace", "bt2020nc",
                      "-tag:v", "hvc1", "-c:a", "aac"],
                    &upright,
                );
                // Rotasi disimpan sebagai display matrix, seperti video HP yang direkam tegak.
                ffmpeg(&["-display_rotation", "90", "-i", &path_string(&upright), "-c", "copy", &path_string(&s.iphone)]);
            });
            scope.spawn(|| {
                lavfi(
                    "testsrc2=s=720x576:r=50:d=3,tinterlace=mode=interleave_bottom,setfield=bff",
                    Some("sine=r=48000:d=3"),
                    &["-c:v", "dvvideo", "-pix_fmt", "yuv420p", "-aspect", "16:9", "-c:a", "pcm_s16le"],
                    &s.dv,
                );
                lavfi(
                    "testsrc=s=720x480:r=30000/1001:d=3",
                    Some("sine=r=48000:d=3"),
                    &["-c:v", "mpeg2video", "-b:v", "6M", "-c:a", "mp2", "-f", "vob"],
                    &s.mod_,
                );
                lavfi("testsrc=s=640x360:r=30:d=3", None, &["-c:v", "wmv2"], &s.wmv);
            });
            scope.spawn(|| {
                lavfi(
                    "testsrc2=s=1920x1080:r=25:d=3",
                    Some("sine=r=48000:d=3"),
                    &["-c:v", "mpeg2video", "-pix_fmt", "yuv422p", "-b:v", "25M", "-c:a", "pcm_s16le", "-f", "mxf"],
                    &s.mxf,
                );
                lavfi(
                    "testsrc2=r=30:d=3",
                    Some("sine=d=3"),
                    &["-vf", "scale=641:361,setsar=1", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt",
                      "yuv444p", "-c:a", "libopus"],
                    &s.odd444,
                );
            });
            scope.spawn(|| {
                lavfi(
                    "testsrc2=s=3840x2160:r=30:d=2",
                    Some("sine=d=2"),
                    &["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac"],
                    &s.drone4k,
                );
                // B-frame (-bf 3) seperti video HP sungguhan, agar urutan frame hasil salin teruji.
                lavfi(
                    "testsrc2=s=1280x720:r=30:d=3",
                    Some("sine=d=3,aformat=channel_layouts=stereo"),
                    &["-c:v", "libx264", "-preset", "veryfast", "-bf", "3", "-pix_fmt", "yuv420p", "-c:a", "aac"],
                    &s.phone,
                );
                lavfi(
                    "testsrc2=s=640x360:r=30:d=3",
                    Some("sine=d=3"),
                    &["-c:v", "libx264", "-preset", "veryfast", "-bf", "3", "-pix_fmt", "yuv420p", "-c:a",
                      "libmp3lame"],
                    &s.h264_avi,
                );
            });
        });
        s
    })
}

/// Konversi ke MP4 dan kembalikan update terakhir, path hasil, dan info ffprobe.
async fn mp4(input: &Path, name: &str, format: VideoFormat) -> (JobUpdate, PathBuf, Value) {
    mp4_with(
        input,
        name,
        format,
        VideoResolution::Source,
        VideoQuality::Balanced,
    )
    .await
}

async fn mp4_with(
    input: &Path,
    name: &str,
    format: VideoFormat,
    resolution: VideoResolution,
    quality: VideoQuality,
) -> (JobUpdate, PathBuf, Value) {
    let mut options = video_options(format, None);
    options.video_resolution = resolution;
    options.video_quality = quality;
    let (update, output) = convert_one(input, name, options).await;
    assert_eq!(output.extension().unwrap(), "mp4");
    assert_frames_in_order(&output);
    let info = inspect(&output);
    (update, output, info)
}

fn size_of(info: &Value) -> (i64, i64) {
    let video = stream(info, "video");
    (
        video["width"].as_i64().unwrap(),
        video["height"].as_i64().unwrap(),
    )
}

fn rotation(info: &Value) -> i64 {
    stream(info, "video")["side_data_list"]
        .as_array()
        .and_then(|list| list.iter().find_map(|d| d["rotation"].as_i64()))
        .unwrap_or(0)
}

#[tokio::test(flavor = "multi_thread")]
async fn probe_file_kamera() {
    let s = samples();
    let paths: Vec<String> = s.all().map(path_string).into();
    let result = queue::probe_files(&tools(), &paths).await.unwrap();
    assert!(result.rejected.is_empty(), "{:?}", result.rejected);
    let file = |path: &Path| {
        result
            .accepted
            .iter()
            .find(|f| f.path == path_string(path))
            .unwrap()
            .clone()
    };

    let mts = file(&s.mts);
    let video = mts.video.unwrap();
    assert_eq!(
        (
            video.codec.as_str(),
            video.width,
            video.height,
            video.interlaced
        ),
        ("h264", 1920, 1080, true)
    );
    assert_eq!(
        mts.audio.map(|a| (a.channels, a.sample_rate)),
        Some((6, 48_000))
    );
    let iphone = file(&s.iphone).video.unwrap();
    assert_eq!(
        (
            iphone.codec.as_str(),
            iphone.hdr,
            iphone.pixel_format.as_str()
        ),
        ("hevc", true, "yuv420p10le")
    );
    assert!((file(&s.dv).video.unwrap().sample_aspect - 64.0 / 45.0).abs() < 0.01);
    let wmv = file(&s.wmv);
    assert!(!wmv.has_audio && wmv.audio.is_none());
    let odd = file(&s.odd444).video.unwrap();
    assert_eq!(
        (odd.width, odd.height, odd.pixel_format.as_str()),
        (641, 361, "yuv444p")
    );
    assert!((file(&s.mod_).video.unwrap().fps - 29.97).abs() < 0.01);
}

#[tokio::test(flavor = "multi_thread")]
async fn mts_interlaced_jadi_progresif() {
    let (interlaced, progressive) = interlace_stats(&samples().mts);
    assert!(interlaced > progressive);

    let (_, output, info) = mp4(&samples().mts, "h264 mts", VideoFormat::H264).await;
    let video = stream(&info, "video");
    assert_eq!(
        (video["codec_name"].as_str(), video["pix_fmt"].as_str()),
        (Some("h264"), Some("yuv420p"))
    );
    assert_eq!(size_of(&info), (1920, 1080));
    assert_eq!(video["avg_frame_rate"], "25/1");
    let audio = stream(&info, "audio");
    assert_eq!(
        (audio["codec_name"].as_str(), audio["channels"].as_i64()),
        (Some("aac"), Some(2))
    );
    assert!((duration(&info) - 3.0).abs() < 0.5);
    let (interlaced, progressive) = interlace_stats(&output);
    assert!(
        progressive > interlaced * 10,
        "{interlaced} interlaced, {progressive} progresif"
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn iphone_hdr_miring_jadi_sdr_tegak() {
    let (_, _, info) = mp4_with(
        &samples().iphone,
        "h264 iphone",
        VideoFormat::H264,
        VideoResolution::P720,
        VideoQuality::Balanced,
    )
    .await;
    let video = stream(&info, "video");
    assert_eq!(video["pix_fmt"], "yuv420p");
    assert_eq!(video["color_transfer"], "bt709");
    assert_eq!(size_of(&info), (720, 1280));
    // Rotasi sudah diterapkan ke gambar, tidak boleh tersisa (dobel diputar).
    assert_eq!(rotation(&info), 0);
}

#[tokio::test(flavor = "multi_thread")]
async fn dv_anamorfik_interlaced() {
    let (_, output, info) = mp4(&samples().dv, "h264 dv", VideoFormat::H264).await;
    assert_eq!(size_of(&info), (1024, 576));
    let sar = stream(&info, "video")["sample_aspect_ratio"].clone();
    assert!(sar.is_null() || sar == "1:1", "{sar}");
    let (interlaced, progressive) = interlace_stats(&output);
    assert!(
        progressive > interlaced * 10,
        "{interlaced} interlaced, {progressive} progresif"
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn mxf_wmv_dan_dimensi_ganjil() {
    let (_, _, mxf) = mp4(&samples().mxf, "h264 mxf", VideoFormat::H264).await;
    assert_eq!(stream(&mxf, "video")["pix_fmt"], "yuv420p");
    assert_eq!(size_of(&mxf), (1920, 1080));
    assert_eq!(stream(&mxf, "audio")["codec_name"], "aac");

    let (_, _, wmv) = mp4(&samples().wmv, "h264 wmv", VideoFormat::H264).await;
    assert_eq!(wmv["streams"].as_array().unwrap().len(), 1);

    let (_, _, odd) = mp4(&samples().odd444, "h264 ganjil", VideoFormat::H264).await;
    assert_eq!(size_of(&odd), (640, 360));
    assert_eq!(stream(&odd, "video")["pix_fmt"], "yuv420p");
}

#[tokio::test(flavor = "multi_thread")]
async fn resolusi_dibatasi_tanpa_memperbesar() {
    let drone = &samples().drone4k;
    let (_, _, full) = mp4(drone, "4k asli", VideoFormat::H264).await;
    assert_eq!(size_of(&full), (3840, 2160));
    let (_, _, p1080) = mp4_with(
        drone,
        "4k 1080",
        VideoFormat::H264,
        VideoResolution::P1080,
        VideoQuality::Balanced,
    )
    .await;
    assert_eq!(size_of(&p1080), (1920, 1080));
    let (_, _, p720) = mp4_with(
        drone,
        "4k 720",
        VideoFormat::H264,
        VideoResolution::P720,
        VideoQuality::Small,
    )
    .await;
    assert_eq!(size_of(&p720), (1280, 720));
    let (_, _, small) = mp4_with(
        &samples().mod_,
        "sd 1080",
        VideoFormat::H264,
        VideoResolution::P1080,
        VideoQuality::Balanced,
    )
    .await;
    assert_eq!(size_of(&small), (720, 480));
}

#[tokio::test(flavor = "multi_thread")]
async fn kualitas_menentukan_ukuran() {
    let mut sizes = Vec::new();
    for (quality, name) in [
        (VideoQuality::Small, "q kecil"),
        (VideoQuality::Balanced, "q seimbang"),
        (VideoQuality::High, "q tinggi"),
    ] {
        let (update, _, _) = mp4_with(
            &samples().phone,
            name,
            VideoFormat::H264,
            VideoResolution::Source,
            quality,
        )
        .await;
        sizes.push(update.output_size.unwrap());
    }
    assert!(sizes[0] < sizes[1] && sizes[1] < sizes[2], "{sizes:?}");
}

#[tokio::test(flavor = "multi_thread")]
async fn h265_dengan_tag_hvc1() {
    let (_, _, info) = mp4(&samples().mod_, "h265 mod", VideoFormat::H265).await;
    let video = stream(&info, "video");
    assert_eq!(
        (
            video["codec_name"].as_str(),
            video["codec_tag_string"].as_str()
        ),
        (Some("hevc"), Some("hvc1"))
    );
    assert_eq!(stream(&info, "audio")["codec_name"], "aac");
    assert!((duration(&info) - 3.0).abs() < 0.5);
}

/// Hash paket video, untuk memastikan salin tidak mengubah gambar.
fn video_hash(path: &Path) -> String {
    ffmpeg_stdout(&[
        "-v",
        "error",
        "-i",
        &path_string(path),
        "-map",
        "0:v:0",
        "-c",
        "copy",
        "-f",
        "hash",
        "-",
    ])
}

#[tokio::test(flavor = "multi_thread")]
async fn salin_tanpa_encode_ulang() {
    let s = samples();
    let (update, _, info) = mp4(&s.mts, "salin mts", VideoFormat::Copy).await;
    assert_eq!(update.note, None);
    assert_eq!(size_of(&info), (1920, 1080));
    assert_eq!(stream(&info, "audio")["codec_name"], "aac");
    assert_eq!(stream(&info, "audio")["channels"], 2);

    let (update, output, _) = mp4(&s.phone, "salin hp", VideoFormat::Copy).await;
    assert_eq!(update.note, None);
    assert_eq!(
        video_hash(&output),
        video_hash(&s.phone),
        "gambar harus identik"
    );

    let (update, _, info) = mp4(&s.iphone, "salin iphone", VideoFormat::Copy).await;
    assert_eq!(update.note, None);
    let video = stream(&info, "video");
    assert_eq!(
        (video["codec_name"].as_str(), video["pix_fmt"].as_str()),
        (Some("hevc"), Some("yuv420p10le"))
    );
    assert_eq!(video["codec_tag_string"], "hvc1");
    assert_eq!(rotation(&info).abs(), 90);
}

#[tokio::test(flavor = "multi_thread")]
async fn yang_tidak_aman_disalin_di_encode() {
    let s = samples();
    for (input, name) in [
        (&s.dv, "salin dv"),
        (&s.odd444, "salin 444"),
        (&s.h264_avi, "salin avi"),
    ] {
        let (update, _, info) = mp4(input, name, VideoFormat::Copy).await;
        assert!(
            matches!(update.note, Some(Message::CopyFallback { .. })),
            "{name}"
        );
        assert_eq!(stream(&info, "video")["codec_name"], "h264");
        assert_eq!(stream(&info, "video")["pix_fmt"], "yuv420p");
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn sumber_mp4_tidak_ditimpa() {
    let dir = work_dir("folder sama");
    let input = dir.join("liburan.mp4");
    fs::copy(&samples().phone, &input).unwrap();
    let before = sha256(&input);
    let (_, updates) = run_queue(&[&input], video_options(VideoFormat::Copy, None)).await;
    let output = dir.join("liburan (1).mp4");
    assert_eq!(
        updates.last().unwrap().output_path,
        Some(path_string(&output))
    );
    assert_eq!(sha256(&input), before);
    assert_decodes_cleanly(&output);
}

#[tokio::test(flavor = "multi_thread")]
async fn rekaman_terpotong_tetap_bisa_diputar() {
    let cut = work_dir("potong").join("terpotong.mts");
    let bytes = fs::read(&samples().mts).unwrap();
    fs::write(&cut, &bytes[..bytes.len() * 6 / 10]).unwrap();
    let (_, _, info) = mp4(&cut, "hasil potong", VideoFormat::H264).await;
    let seconds = duration(&info);
    assert!(seconds > 1.0 && seconds < 3.0, "{seconds}");
}

#[tokio::test(flavor = "multi_thread")]
async fn batal_di_tengah_encode() {
    let dir = work_dir("batal video");
    let runner = QueueRunner::default();
    let inputs: [&Path; 2] = [&samples().drone4k, &samples().mts];
    let summary = runner
        .run(
            &tools(),
            &request(&inputs, video_options(VideoFormat::H265, Some(&dir))),
            |update| {
                if update.status == JobStatus::Processing && update.progress > 0.05 {
                    runner.cancel();
                }
            },
        )
        .await
        .unwrap();
    assert_eq!((summary.succeeded, summary.cancelled), (0, 2));
    assert!(files_under(&dir).is_empty(), "{:?}", files_under(&dir));
}

#[tokio::test(flavor = "multi_thread")]
async fn semua_file_kamera_sekaligus() {
    let dir = work_dir("batch");
    let inputs = samples().all();
    let mut options = video_options(VideoFormat::H264, Some(&dir));
    options.video_resolution = VideoResolution::P720;
    let (summary, updates) = run_queue(&inputs, options).await;
    assert_eq!(
        (summary.succeeded as usize, summary.failed),
        (inputs.len(), 0),
        "{:?}",
        finals(&updates)
    );
    let outputs = files_under(&dir);
    assert_eq!(outputs.len(), inputs.len());
    for output in outputs {
        assert_eq!(output.extension().unwrap(), "mp4");
        assert_decodes_cleanly(&output);
    }
}
