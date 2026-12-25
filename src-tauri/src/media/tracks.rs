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

/// Argumen `-map`. Daftar kosong = trek pertama. `mix` menggabungkan semua jadi satu stereo.
pub fn map_args(tracks: &[SelectedTrack], mix: bool) -> Vec<String> {
    if tracks.is_empty() {
        return strings(&["-map", "0:a:0"]);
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
        return vec![
            "-filter_complex".into(),
            format!("{inputs}{filter}[mix]"),
            "-map".into(),
            "[mix]".into(),
        ];
    }
    tracks
        .iter()
        .flat_map(|track| ["-map".into(), format!("0:a:{}", track.index)])
        .collect()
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
        assert_eq!(map_args(&[], true), ["-map", "0:a:0"]);
        assert_eq!(map_args(&[track(2, 1)], true), ["-map", "0:a:2"]);
        assert_eq!(
            map_args(&[track(0, 1), track(1, 1)], true)[1],
            "[0:a:0][0:a:1]amerge=inputs=2[mix]"
        );
        assert!(map_args(&[track(0, 2), track(1, 2)], true)[1].contains("amix=inputs=2"));
        assert_eq!(
            map_args(&[track(0, 1), track(3, 1)], false),
            ["-map", "0:a:0", "-map", "0:a:3"]
        );
    }
}
