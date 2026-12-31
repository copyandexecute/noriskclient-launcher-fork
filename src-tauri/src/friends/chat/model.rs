use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum ChatCard {
    #[serde(rename_all = "camelCase")]
    Call {
        call_id: String,
        started_at: i64,
        #[serde(default)]
        ended_at: Option<i64>,
        #[serde(default)]
        participants: Vec<Uuid>,
        #[serde(default)]
        missed: Vec<Uuid>,
    },
    #[serde(other)]
    Other,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessage {
    pub id: String,
    pub chat_id: String,
    pub sender_id: Uuid,
    pub content: String,
    pub created_at: i64,
    pub edited_at: Option<i64>,
    pub deleted: bool,
    pub reply_to: Option<ReplyPreview>,
    pub reactions: Vec<Reaction>,
    pub images: Vec<ChatImage>,
    pub card: Option<ChatCard>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub nonce: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplyPreview {
    pub id: String,
    pub sender_id: Option<Uuid>,
    pub content: String,
    pub deleted: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Reaction {
    pub emoji: String,
    pub users: Vec<Uuid>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatImage {
    pub url: String,
    pub preview_url: String,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatSummary {
    pub id: String,
    pub members: Vec<Uuid>,
    pub name: Option<String>,
    pub unread: u32,
    pub last_message: Option<LastMessage>,
    #[serde(default)]
    pub is_group: bool,
    #[serde(default)]
    pub owner: Option<Uuid>,
    #[serde(default)]
    pub names: HashMap<Uuid, String>,
    #[serde(default)]
    pub active_at: i64,
    #[serde(default)]
    pub muted: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LastMessage {
    pub sender_id: Uuid,
    pub content: String,
    pub created_at: i64,
    pub deleted: bool,
    pub image_count: u32,
    pub is_call: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct MessagePage {
    pub messages: Vec<ChatMessage>,
    pub next: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct SyncedMessages {
    #[serde(flatten)]
    pub page: MessagePage,
    pub older: Vec<ChatMessage>,
    pub reset: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MessageRemoved {
    pub chat_id: String,
    pub id: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TypingEvent {
    pub chat_id: String,
    pub user_id: Uuid,
    pub typing: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum GroupChange {
    Add { members: Vec<Uuid> },
    Remove { member: Uuid },
    Rename { name: String },
    Mute { muted: bool },
    Leave,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct ChatCapabilities {
    pub images: bool,
    pub actions: bool,
    pub groups: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ImageUpload {
    pub name: String,
    pub data: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutgoingMessage {
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reply_to: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub nonce: Option<String>,
}

pub struct ChatAuth {
    pub token: String,
    pub account: Uuid,
    pub is_experimental: bool,
}

impl From<&ChatMessage> for LastMessage {
    fn from(message: &ChatMessage) -> Self {
        Self {
            sender_id: message.sender_id,
            content: message.content.clone(),
            created_at: message.created_at,
            deleted: message.deleted,
            image_count: message.images.len() as u32,
            is_call: matches!(message.card, Some(ChatCard::Call { .. })),
        }
    }
}
