//! Parser output `-progress pipe:1` (baris `key=value`).

/// Progress 0..1 dari satu baris, atau `None` jika baris itu bukan info progress.
pub fn fraction(line: &str, duration_sec: f64) -> Option<f64> {
    let (key, value) = line.trim().split_once('=')?;
    match key {
        "progress" if value == "end" => Some(1.0),
        "out_time_us" if duration_sec > 0.0 => {
            let micros = value.parse::<f64>().ok().filter(|us| *us >= 0.0)?;
            Some((micros / 1_000_000.0 / duration_sec).min(1.0))
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn waktu_keluaran_dibagi_durasi() {
        assert_eq!(fraction("out_time_us=2500000", 10.0), Some(0.25));
        assert_eq!(fraction("out_time_us=9000000\r", 1.0), Some(1.0));
        assert_eq!(fraction("progress=end", 10.0), Some(1.0));
    }

    #[test]
    fn baris_lain_dan_nilai_tidak_valid_diabaikan() {
        for line in [
            "frame=1",
            "progress=continue",
            "out_time_us=N/A",
            "out_time_us=-5",
            "tanpa tanda",
        ] {
            assert_eq!(fraction(line, 10.0), None, "{line}");
        }
        assert_eq!(fraction("out_time_us=5000000", 0.0), None);
    }
}
