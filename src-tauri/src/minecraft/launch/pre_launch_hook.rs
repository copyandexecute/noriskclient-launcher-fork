use crate::error::{AppError, Result};
use crate::utils::command_line::split_command;
use crate::utils::host_command::host_command;
use std::path::Path;

pub fn run_pre_launch_hook(hook: &str, game_directory: &Path) -> Result<()> {
    let parts = split_command(hook);
    let Some((program, args)) = parts.split_first() else {
        return Ok(());
    };

    let status = host_command(program)
        .args(args)
        .current_dir(game_directory)
        .status()
        .map_err(|e| {
            AppError::ProcessSpawnFailed(format!(
                "Pre-launch hook \"{program}\": {e}. Change or clear it in Settings > Advanced > Game Hooks"
            ))
        })?;

    if !status.success() {
        return Err(AppError::Other(format!(
            "Pre-launch hook failed with exit code: {}",
            status.code().unwrap_or(-1)
        )));
    }
    Ok(())
}
