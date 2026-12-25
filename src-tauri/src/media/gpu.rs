//! Mencari encoder GPU yang benar-benar bisa dipakai di komputer ini.

use tokio_util::sync::CancellationToken;

use super::process;
use super::strings;
use super::tools::Tools;
use super::video::GpuEncoder;
use crate::model::VideoFormat;

/// Encoder bisa terdaftar di ffmpeg tanpa perangkat atau driver yang cocok, jadi tiap
/// kandidat dicoba meng-encode beberapa frame.
pub(crate) async fn detect(
    tools: &Tools,
    codec: VideoFormat,
    cancel: &CancellationToken,
) -> Option<GpuEncoder> {
    for gpu in GpuEncoder::ALL {
        let encoder = gpu.encoder(codec);
        let args = strings(&[
            "-hide_banner",
            "-nostdin",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "color=size=640x360:rate=25",
            "-frames:v",
            "5",
            "-pix_fmt",
            "yuv420p",
            "-c:v",
            &encoder,
            "-f",
            "null",
            "-",
        ]);
        if process::capture(&tools.ffmpeg, &args, cancel).await.is_ok() {
            return Some(gpu);
        }
    }
    None
}
