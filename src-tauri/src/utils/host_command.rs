use std::ffi::OsStr;
use std::process::Command;

pub fn host_command(program: impl AsRef<OsStr>) -> Command {
    #[allow(unused_mut)]
    let mut command = Command::new(program);
    #[cfg(target_os = "linux")]
    crate::utils::appimage_env::restore_host_std(&mut command);
    command
}
