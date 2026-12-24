//! FFmpeg tidak boleh tertinggal jika aplikasi mati (crash atau dimatikan paksa).
//!
//! Proses aplikasi sendiri dimasukkan ke Windows Job Object "kill on close". Semua proses
//! anak otomatis ikut sejak dibuat, jadi tidak ada celah antara membuat proses dan
//! memasukkannya ke job. Saat aplikasi berakhir dengan cara apa pun, Windows mematikan anaknya.

use win32job::Job;

/// Panggil sekali saat aplikasi mulai. Job sengaja tidak dilepas selama aplikasi hidup.
pub fn kill_children_on_exit() -> Result<(), win32job::JobError> {
    let job = Job::create()?;
    let mut limits = job.query_extended_limit_info()?;
    limits.limit_kill_on_job_close();
    job.set_extended_limit_info(&limits)?;
    job.assign_current_process()?;
    std::mem::forget(job);
    Ok(())
}
