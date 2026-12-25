//! Memilih trek audio sumber: satu trek apa adanya, beberapa trek dipisah, atau digabung.

use serde::Deserialize;

use super::strings;

/// Trek yang diambil, dengan info yang menentukan argumennya.
#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct SelectedTrack {
    /// Nomor di antara trek audio (0 = pertama).
    pub index: u32,
    pub channels: u32,
    pub codec: String,
}

/// Trek sumber yang membentuk tiap trek audio hasil. Kosong = trek pertama.
pub fn outputs(tracks: &[SelectedTrack], mix: bool) -> Vec<&[SelectedTrack]> {
    if tracks.is_empty() || (mix && tracks.len() > 1) {
        vec![tracks]
    } else {
        tracks.chunks(1).collect()
    }
}

/// Argumen `-map`. Daftar kosong = trek pertama. `mix` menggabungkan semua jadi satu stereo.
/// `filters`: filter tambahan per trek hasil (urutan `outputs`); kosong = tanpa filter.
pub fn map_args(tracks: &[SelectedTrack], mix: bool, filters: &[Option<String>]) -> Vec<String> {
    // Trek hasil yang tidak lewat filter_complex diberi filter biasa.
    let simple = || {
        filters.iter().enumerate().filter_map(|(index, filter)| {
            let filter = filter.clone()?;
            Some([format!("-filter:a:{index}"), filter])
        })
    };
    if tracks.is_empty() {
        let mut args = strings(&["-map", "0:a:0"]);
        args.extend(simple().flatten());
        return args;
    }
    if mix && tracks.len() > 1 {
        let inputs: String = tracks
            .iter()
            .map(|track| format!("[0:a:{}]", track.index))
            .collect();
        // Dua trek mono (mic kiri dan kanan kamera) cukup disandingkan tanpa mengubah volume.
        // Selain itu dicampur; amix membagi volume agar tidak pecah.
        let filter = if tracks.len() == 2 && tracks.iter().all(|track| track.channels == 1) {
            "amerge=inputs=2".to_string()
        } else {
            format!(
                "amix=inputs={}:duration=longest,aformat=channel_layouts=stereo",
                tracks.len()
            )
        };
        // Keluaran filter_complex tidak boleh difilter lagi, jadi disambung di sini.
        let extra = filters
            .first()
            .and_then(Option::as_ref)
            .map(|extra| format!(",{extra}"))
            .unwrap_or_default();
        return vec![
            "-filter_complex".into(),
            format!("{inputs}{filter}{extra}[mix]"),
            "-map".into(),
            "[mix]".into(),
        ];
    }
    let mut args: Vec<String> = tracks
        .iter()
        .flat_map(|track| ["-map".into(), format!("0:a:{}", track.index)])
        .collect();
    args.extend(simple().flatten());
    args
}

#[cfg(test)]
mod tests {
    use super::*;

    fn track(index: u32, channels: u32) -> SelectedTrack {
        SelectedTrack {
            index,
            channels,
            codec: "pcm_s16le".into(),
        }
    }

    #[test]
    fn pemetaan_trek() {
        assert_eq!(map_args(&[], true, &[]), ["-map", "0:a:0"]);
        assert_eq!(map_args(&[track(2, 1)], true, &[]), ["-map", "0:a:2"]);
        assert_eq!(
            map_args(&[track(0, 1), track(1, 1)], true, &[])[1],
            "[0:a:0][0:a:1]amerge=inputs=2[mix]"
        );
        assert!(map_args(&[track(0, 2), track(1, 2)], true, &[])[1].contains("amix=inputs=2"));
        assert_eq!(
            map_args(&[track(0, 1), track(3, 1)], false, &[]),
            ["-map", "0:a:0", "-map", "0:a:3"]
        );
    }

    #[test]
    fn filter_per_trek_hasil() {
        let two = [track(0, 1), track(1, 1)];
        let filters = [Some("volume=2".to_string()), None];
        assert_eq!(outputs(&two, true).len(), 1);
        assert_eq!(outputs(&two, false).len(), 2);
        assert_eq!(outputs(&[], true).len(), 1);
        assert_eq!(
            map_args(&two, true, &filters)[1],
            "[0:a:0][0:a:1]amerge=inputs=2,volume=2[mix]"
        );
        assert_eq!(
            map_args(&two, false, &filters)[4..],
            ["-filter:a:0", "volume=2"]
        );
    }
}
