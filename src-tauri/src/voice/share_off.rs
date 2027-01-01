use crate::state::state_manager::State;
use norisk_voice::call::CallMachine;
use norisk_voice::control::ShareToken;
use tauri::AppHandle;
use uuid::Uuid;

#[derive(Default)]
pub struct Shares;

impl Shares {
    pub fn on_token(&self, _: ShareToken) {}

    pub fn on_error(&self, _: Uuid, _: &str) {}

    pub fn follow(&self, _: &AppHandle, _: &State, _: &CallMachine) {}
}
