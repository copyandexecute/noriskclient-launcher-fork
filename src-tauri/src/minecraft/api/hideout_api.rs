use serde::Deserialize;

use crate::error::Result;
use crate::utils::api_base::service_url;
use crate::utils::http_client::nrc_post;

#[derive(Deserialize)]
struct Ticket {
    ticket: String,
}

pub struct HideoutApi;

impl HideoutApi {
    pub async fn ticket(token: &str, is_experimental: bool) -> Result<String> {
        let answer = nrc_post(service_url(is_experimental, "hideout", "ticket"))
            .bearer(token)
            .json::<Ticket>("Hideout ticket")
            .await?;
        Ok(answer.ticket)
    }
}
