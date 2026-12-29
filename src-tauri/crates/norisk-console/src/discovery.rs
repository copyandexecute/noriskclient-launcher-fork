use std::sync::LazyLock;

use aes::cipher::generic_array::GenericArray;
use aes::cipher::{BlockDecrypt, BlockEncrypt, KeyInit};
use aes::Aes256;
use hmac::{Hmac, Mac};
use serde::Deserialize;
use sha2::{Digest, Sha256};

use crate::wire::{put_string, put_var_i32, Reader, WireError};

const APPLICATION_ID: u64 = 0xdead_beef;
const CHECKSUM: usize = 32;
const BLOCK: usize = 16;
const VERSION: u64 = 1;
const HEADER: usize = 20;
const CARD_VERSION: u8 = 7;
const CONNECTION_LAN: i32 = 4;
const MAX_TEXT: usize = 64;

const REQUEST: u16 = 0;
const RESPONSE: u16 = 1;
const MESSAGE: u16 = 2;
const RELIABLE: u16 = 3;
const RECEIPT: u16 = 4;

static KEY: LazyLock<[u8; 32]> = LazyLock::new(|| Sha256::digest(APPLICATION_ID.to_le_bytes()).into());

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Packet {
    pub sender: u64,
    pub body: Body,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Body {
    Request,
    Response { card: Vec<u8> },
    Message { recipient: u64, text: String },
    Reliable { delivery: Delivery, text: String },
    Receipt(Delivery),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Delivery {
    pub recipient: u64,
    pub session: u64,
    pub sequence: u64,
}

impl Delivery {
    fn read(reader: &mut Reader) -> Result<Self, WireError> {
        Ok(Self { recipient: reader.u64()?, session: reader.u64()?, sequence: reader.u64()? })
    }

    fn write(&self, out: &mut Vec<u8>) {
        for value in [self.recipient, self.session, self.sequence] {
            out.extend_from_slice(&value.to_le_bytes());
        }
    }
}

impl Packet {
    pub fn seal(&self) -> Vec<u8> {
        let plain = self.plain();
        let mut sealed = checksum(&plain).finalize().into_bytes().to_vec();
        sealed.extend(encrypt(plain));
        sealed
    }

    pub fn open(sealed: &[u8]) -> Result<Self, WireError> {
        let mut reader = Reader(sealed);
        let expected = reader.take(CHECKSUM)?;
        let plain = decrypt(reader.rest())?;
        checksum(&plain).verify_slice(expected).map_err(|_| WireError::Checksum)?;
        Self::read(&mut Reader(&plain))
    }

    fn plain(&self) -> Vec<u8> {
        let (kind, body) = match &self.body {
            Body::Request => (REQUEST, Vec::new()),
            Body::Response { card } => (RESPONSE, sized(hex::encode(card).as_bytes())),
            Body::Message { recipient, text } => (MESSAGE, message(*recipient, text)),
            Body::Reliable { delivery, text } => {
                let mut body = Vec::new();
                delivery.write(&mut body);
                body.extend(frame(MESSAGE, self.sender, &message(delivery.recipient, text)));
                (RELIABLE, body)
            }
            Body::Receipt(delivery) => {
                let mut body = Vec::new();
                delivery.write(&mut body);
                (RECEIPT, body)
            }
        };
        frame(kind, self.sender, &body)
    }

    fn read(reader: &mut Reader) -> Result<Self, WireError> {
        let (kind, sender) = read_header(reader)?;
        let body = match kind {
            REQUEST => Body::Request,
            RESPONSE => {
                let length = reader.u32()? as usize;
                let card = hex::decode(reader.take(length)?).map_err(|_| WireError::Invalid("the world card is not hex"))?;
                Body::Response { card }
            }
            MESSAGE => {
                let (recipient, text) = read_message(reader)?;
                Body::Message { recipient, text }
            }
            RELIABLE => {
                let delivery = Delivery::read(reader)?;
                if read_header(reader)? != (MESSAGE, sender) {
                    return Err(WireError::Invalid("a reliable packet holds something else than a message"));
                }
                let (_, text) = read_message(reader)?;
                Body::Reliable { delivery, text }
            }
            RECEIPT => Body::Receipt(Delivery::read(reader)?),
            _ => return Err(WireError::Invalid("unknown packet")),
        };
        Ok(Self { sender, body })
    }
}

fn frame(kind: u16, sender: u64, body: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(HEADER + body.len());
    out.extend_from_slice(&((HEADER + body.len()) as u16).to_le_bytes());
    out.extend_from_slice(&kind.to_le_bytes());
    out.extend_from_slice(&sender.to_le_bytes());
    out.extend_from_slice(&VERSION.to_le_bytes());
    out.extend_from_slice(body);
    out
}

fn read_header(reader: &mut Reader) -> Result<(u16, u64), WireError> {
    reader.u16()?;
    let header = (reader.u16()?, reader.u64()?);
    reader.u64()?;
    Ok(header)
}

fn sized(data: &[u8]) -> Vec<u8> {
    let mut out = (data.len() as u32).to_le_bytes().to_vec();
    out.extend_from_slice(data);
    out
}

fn message(recipient: u64, text: &str) -> Vec<u8> {
    let mut out = recipient.to_le_bytes().to_vec();
    out.extend(sized(text.as_bytes()));
    out
}

fn read_message(reader: &mut Reader) -> Result<(u64, String), WireError> {
    let recipient = reader.u64()?;
    let declared = reader.u32()? as usize;
    let text = reader.rest();
    if declared > text.len() {
        return Err(WireError::Short);
    }
    let text = String::from_utf8(text.to_vec()).map_err(|_| WireError::Invalid("a message is not text"))?;
    Ok((recipient, text))
}

fn checksum(plain: &[u8]) -> Hmac<Sha256> {
    let mut mac = <Hmac<Sha256> as Mac>::new_from_slice(&*KEY).expect("a checksum takes keys of any length");
    mac.update(plain);
    mac
}

fn encrypt(mut data: Vec<u8>) -> Vec<u8> {
    let padding = BLOCK - data.len() % BLOCK;
    data.resize(data.len() + padding, padding as u8);
    let cipher = Aes256::new(GenericArray::from_slice(&*KEY));
    for block in data.chunks_exact_mut(BLOCK) {
        cipher.encrypt_block(GenericArray::from_mut_slice(block));
    }
    data
}

fn decrypt(sealed: &[u8]) -> Result<Vec<u8>, WireError> {
    if sealed.is_empty() || sealed.len() % BLOCK != 0 {
        return Err(WireError::Short);
    }
    let mut data = sealed.to_vec();
    let cipher = Aes256::new(GenericArray::from_slice(&*KEY));
    for block in data.chunks_exact_mut(BLOCK) {
        cipher.decrypt_block(GenericArray::from_mut_slice(block));
    }
    let padding = usize::from(data[data.len() - 1]);
    if padding == 0 || padding > BLOCK {
        return Err(WireError::Invalid("wrong padding"));
    }
    data.truncate(data.len() - padding);
    Ok(data)
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorldCard {
    pub name: String,
    pub level: String,
    pub version: String,
    pub protocol: i32,
    pub players: i32,
    pub max_players: i32,
    pub game_type: i32,
}

impl WorldCard {
    pub fn encode(&self, nonce: &str) -> Vec<u8> {
        let mut out = vec![CARD_VERSION];
        put_string(&mut out, &shortened(&self.name));
        put_var_i32(&mut out, self.protocol);
        put_string(&mut out, &shortened(&self.version));
        put_string(&mut out, &shortened(&self.level));
        put_var_i32(&mut out, self.players);
        put_var_i32(&mut out, self.max_players);
        put_var_i32(&mut out, self.game_type);
        let (editor_world, hardcore, online_accounts, own_accounts) = (0, 0, 1, 1);
        out.extend([editor_world, hardcore, online_accounts, own_accounts]);
        put_string(&mut out, nonce);
        put_var_i32(&mut out, CONNECTION_LAN);
        out
    }
}

fn shortened(text: &str) -> String {
    text.chars().take(MAX_TEXT).collect()
}
