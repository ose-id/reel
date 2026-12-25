//! Normalisasi volume dua tahap dengan `loudnorm` (EBU R128): ukur dulu seluruh trek, lalu
//! terapkan hasil ukurnya supaya volume tepat di target.

use serde::Deserialize;
use tokio_util::sync::CancellationToken;

use super::tools::Tools;
use super::tracks::{self, SelectedTrack};
use super::{input_prefix, output_suffix, process, progress, strings};
use crate::error::Result;
use crate::rules::LoudnessTarget;

/// Di bawah ini (atau tidak terukur) dianggap senyap; menaikkannya hanya memperbesar desis.
const SILENCE_LUFS: f64 = -70.0;

/// Satu trek audio di file hasil, sebelum dinormalisasi.
pub struct Stream<'a> {
    pub tracks: &'a [SelectedTrack],
    pub mix: bool,
    /// Turunkan ke stereo sebelum diukur: volume harus dihitung dari yang benar-benar ditulis.
    pub downmix: bool,
    /// 0 = tidak diketahui.
    pub sample_rate: u32,
}

/// Angka dari tahap ukur. ffmpeg menuliskannya sebagai teks ("-inf" untuk senyap).
#[derive(Deserialize)]
struct Report {
    input_i: String,
    input_tp: String,
    input_lra: String,
    input_thresh: String,
    target_offset: String,
}

fn goal(target: LoudnessTarget) -> String {
    format!(
        "loudnorm=I={}:TP={}:LRA={}",
        target.integrated, target.true_peak, target.range
    )
}

fn with_downmix(stream: &Stream<'_>, filter: String) -> String {
    if stream.downmix {
        format!("aformat=channel_layouts=stereo,{filter}")
    } else {
        filter
    }
}

fn measure_args(input: &str, stream: &Stream<'_>, target: LoudnessTarget) -> Vec<String> {
    let filter = with_downmix(
        stream,
        format!("{}:print_format=json:stats_file=-", goal(target)),
    );
    let mut args = input_prefix(input);
    args.extend(tracks::map_args(stream.tracks, stream.mix, &[Some(filter)]));
    args.extend(strings(&["-vn", "-sn", "-dn", "-f", "null"]));
    args.extend(output_suffix("-"));
    args
}

/// Filter tahap kedua, atau `None` jika rekamannya senyap atau terlalu pendek untuk diukur.
fn apply_filter(output: &str, stream: &Stream<'_>, target: LoudnessTarget) -> Option<String> {
    // Keluaran tahap ukur: baris progress, lalu satu blok JSON.
    let json = &output[output.find('{')?..=output.rfind('}')?];
    let report: Report = serde_json::from_str(json).ok()?;
    let number = |text: &str, min: f64, max: f64| {
        let value = text.parse::<f64>().ok().filter(|n| n.is_finite())?;
        Some(value.clamp(min, max))
    };
    let integrated = number(&report.input_i, -99.0, 0.0).filter(|i| *i > SILENCE_LUFS)?;
    let filter = format!(
        "{}:measured_I={integrated}:measured_TP={}:measured_LRA={}:measured_thresh={}:offset={}:linear=true",
        goal(target),
        number(&report.input_tp, -99.0, 99.0)?,
        number(&report.input_lra, 0.0, 99.0)?,
        number(&report.input_thresh, -99.0, 0.0)?,
        number(&report.target_offset, -99.0, 99.0)?,
    );
    // loudnorm bekerja di 192 kHz; kembalikan ke sample rate sumber.
    let rate = if stream.sample_rate > 0 {
        stream.sample_rate
    } else {
        48_000
    };
    Some(with_downmix(stream, format!("{filter},aresample={rate}")))
}

/// Ukur satu trek hasil dan kembalikan filter yang membawanya ke target.
pub async fn measure(
    tools: &Tools,
    input: &str,
    stream: &Stream<'_>,
    target: LoudnessTarget,
    duration_sec: f64,
    cancel: &CancellationToken,
    mut on_progress: impl FnMut(f64) + Send,
) -> Result<Option<String>> {
    let args = measure_args(input, stream, target);
    let mut output = String::new();
    process::run_lines(&tools.ffmpeg, &args, cancel, |line| {
        if let Some(fraction) = progress::fraction(line, duration_sec) {
            on_progress(fraction);
        }
        output.push_str(line);
        output.push('\n');
    })
    .await?;
    Ok(apply_filter(&output, stream, target))
}

#[cfg(test)]
mod tests {
    use super::*;

    const TARGET: LoudnessTarget = LoudnessTarget {
        integrated: -14.0,
        true_peak: -1.0,
        range: 11.0,
    };

    fn stream(downmix: bool) -> Stream<'static> {
        Stream {
            tracks: &[],
            mix: false,
            downmix,
            sample_rate: 44_100,
        }
    }

    fn report(integrated: &str, offset: &str) -> String {
        format!(
            "out_time_us=1\nprogress=end\n{{\n\"input_i\" : \"{integrated}\",\n\"input_tp\" : \"-38.05\",\n\
             \"input_lra\" : \"0.00\",\n\"input_thresh\" : \"-51.75\",\n\"target_offset\" : \"{offset}\"\n}}\n"
        )
    }

    #[test]
    fn hasil_ukur_jadi_filter() {
        let filter = apply_filter(&report("-41.75", "0.04"), &stream(false), TARGET).unwrap();
        assert!(filter.starts_with("loudnorm=I=-14:TP=-1:LRA=11:measured_I=-41.75:"));
        assert!(filter.ends_with("offset=0.04:linear=true,aresample=44100"));
        let downmixed = apply_filter(&report("-20", "0"), &stream(true), TARGET).unwrap();
        assert!(downmixed.starts_with("aformat=channel_layouts=stereo,loudnorm="));
    }

    #[test]
    fn senyap_atau_tidak_terukur_dilewati() {
        for output in [
            report("-inf", "inf"),
            report("-80.00", "0"),
            "progress=end\n".into(),
        ] {
            assert_eq!(apply_filter(&output, &stream(false), TARGET), None);
        }
    }
}
