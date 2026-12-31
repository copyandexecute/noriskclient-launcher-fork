use crate::commands::request_context::account_ctx_mode;
use crate::error::{AppError, Result};
use crate::feature_flags;
use crate::live::connection::{LiveAccess, LiveEvents, LiveTarget};
use crate::live::protocol::{gateway_url, is_live_enabled, GatewayClient};
use serde_json::Value;
use tauri::{AppHandle, Emitter};

pub struct ActiveAccount;

impl LiveAccess for ActiveAccount {
    async fn target(&self, fresh_token: bool) -> Result<Option<LiveTarget>> {
        let ctx = account_ctx_mode(None, None, fresh_token).await.map_err(|e| AppError::Other(e.message))?;
        if !is_live_enabled(ctx.is_experimental, &feature_flags::snapshot()) {
            return Ok(None);
        }
        let player = ctx.account_uuid.ok_or(AppError::NoCredentialsError)?;
        let url = gateway_url(ctx.is_experimental, GatewayClient::current(), &player);
        Ok(Some(LiveTarget { url, token: ctx.token }))
    }
}

impl LiveEvents for AppHandle {
    fn emit(&self, event: &str, payload: Value) {
        let _ = Emitter::emit(self, event, payload);
    }

    #[cfg(desktop)]
    fn voice(&self, body: Vec<u8>) {
        crate::voice::service::deliver(self, body);
    }

    #[cfg(desktop)]
    fn connected(&self) {
        crate::voice::service::reconnected(self);
    }

    #[cfg(desktop)]
    fn signed_out(&self) {
        crate::voice::service::signed_out(self);
    }
}
