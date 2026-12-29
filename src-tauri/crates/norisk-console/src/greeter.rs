use std::io::{Read, Write};

use flate2::read::DeflateDecoder;
use flate2::write::DeflateEncoder;
use flate2::Compression;

use crate::recorded;
use crate::wire::{put_string, put_var_u32, Reader, WireError};
use crate::Destination;

pub mod id {
    pub const LOGIN: u32 = 1;
    pub const PLAY_STATUS: u32 = 2;
    pub const RESOURCE_PACKS: u32 = 6;
    pub const RESOURCE_PACK_STACK: u32 = 7;
    pub const RESOURCE_PACK_ANSWER: u32 = 8;
    pub const START_GAME: u32 = 11;
    pub const CHUNK_RADIUS_REQUEST: u32 = 69;
    pub const CHUNK_RADIUS: u32 = 70;
    pub const TRANSFER: u32 = 85;
    pub const PLAYER_READY: u32 = 113;
    pub const NETWORK_SETTINGS: u32 = 143;
    pub const CREATIVE_CONTENT: u32 = 145;
    pub const ITEM_REGISTRY: u32 = 162;
    pub const NETWORK_SETTINGS_REQUEST: u32 = 193;
    pub const JIGSAWS: u32 = 313;
    pub const VOXEL_SHAPES: u32 = 337;
}

const PACKS_REFUSED: u8 = 0;
const PACKS_FINISHED: u8 = 3;
const LOGIN_ACCEPTED: [u8; 4] = [0, 0, 0, 0];
const PLAYER_SPAWNED: [u8; 4] = [0, 0, 0, 3];
const SIXTEEN_CHUNKS: [u8; 1] = [0x20];
const PROTOCOL_26_70: u32 = 2259;
const PACKET_ID: u32 = 0x3ff;

const COMPRESS_FROM: usize = 256;
const DEFLATED: u8 = 0;
const UNCOMPRESSED: u8 = 0xff;
const MAX_BATCH: u64 = 4 << 20;
const MAX_PACKETS: usize = 1600;

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum GreetError {
    #[error(transparent)]
    Wire(#[from] WireError),
    #[error("the console refused the resource packs")]
    PacksRefused,
}

pub struct Greeter {
    destination: Destination,
    protocol: u32,
    compressed: bool,
    transferred: bool,
}

impl Greeter {
    pub fn new(destination: Destination) -> Self {
        Self { destination, protocol: 0, compressed: false, transferred: false }
    }

    pub fn transferred(&self) -> bool {
        self.transferred
    }

    pub fn answer(&mut self, message: &[u8]) -> Result<Vec<Vec<u8>>, GreetError> {
        let mut answers = Vec::new();
        for (id, payload) in decode_batch(message, self.compressed)? {
            let packets = self.answer_packet(id, &payload)?;
            if !packets.is_empty() {
                answers.push(encode_batch(&packets, self.compressed));
            }
            self.compressed |= id == id::NETWORK_SETTINGS_REQUEST;
        }
        Ok(answers)
    }

    fn answer_packet(&mut self, id: u32, payload: &[u8]) -> Result<Vec<(u32, Vec<u8>)>, GreetError> {
        let packets = match id {
            id::NETWORK_SETTINGS_REQUEST => {
                self.protocol = Reader(payload).array().map(u32::from_be_bytes)?;
                log::info!("[Console] A console with protocol {} joins", self.protocol);
                vec![(id::NETWORK_SETTINGS, self.network_settings())]
            }
            id::LOGIN => vec![(id::PLAY_STATUS, LOGIN_ACCEPTED.to_vec()), (id::RESOURCE_PACKS, vec![0; 22])],
            id::RESOURCE_PACK_ANSWER => match Reader(payload).take(1)?[0] {
                PACKS_REFUSED => return Err(GreetError::PacksRefused),
                PACKS_FINISHED => vec![
                    (id::JIGSAWS, recorded::JIGSAWS.clone()),
                    (id::VOXEL_SHAPES, vec![0; 4]),
                    (id::START_GAME, recorded::START_GAME.clone()),
                    (id::ITEM_REGISTRY, vec![0]),
                ],
                _ => vec![(id::RESOURCE_PACK_STACK, recorded::STACK.clone())],
            },
            id::CHUNK_RADIUS_REQUEST => vec![
                (id::CHUNK_RADIUS, SIXTEEN_CHUNKS.to_vec()),
                (id::PLAY_STATUS, PLAYER_SPAWNED.to_vec()),
                (id::CREATIVE_CONTENT, vec![0; 2]),
            ],
            id::PLAYER_READY => {
                self.transferred = true;
                vec![(id::TRANSFER, self.transfer())]
            }
            _ => Vec::new(),
        };
        Ok(packets)
    }

    fn network_settings(&self) -> Vec<u8> {
        let mut out = (COMPRESS_FROM as u16).to_le_bytes().to_vec();
        out.extend([0; 8]);
        self.end_for_26_70(&mut out);
        out
    }

    fn transfer(&self) -> Vec<u8> {
        let mut out = Vec::new();
        put_string(&mut out, &self.destination.host);
        out.extend_from_slice(&self.destination.port.to_le_bytes());
        out.extend([0; 2]);
        self.end_for_26_70(&mut out);
        out
    }

    fn end_for_26_70(&self, out: &mut Vec<u8>) {
        if self.protocol >= PROTOCOL_26_70 {
            out.push(0);
        }
    }
}

pub fn encode_batch(packets: &[(u32, Vec<u8>)], compressed: bool) -> Vec<u8> {
    let mut plain = Vec::new();
    for (id, payload) in packets {
        let mut packet = Vec::with_capacity(payload.len() + 2);
        put_var_u32(&mut packet, *id);
        packet.extend_from_slice(payload);
        put_var_u32(&mut plain, packet.len() as u32);
        plain.extend(packet);
    }
    if !compressed {
        return plain;
    }
    if plain.len() < COMPRESS_FROM {
        plain.insert(0, UNCOMPRESSED);
        return plain;
    }
    let mut encoder = DeflateEncoder::new(vec![DEFLATED], Compression::default());
    encoder.write_all(&plain).and_then(|()| encoder.finish()).expect("writing to memory does not fail")
}

pub fn decode_batch(message: &[u8], compressed: bool) -> Result<Vec<(u32, Vec<u8>)>, WireError> {
    let plain = if compressed { decompress(message)? } else { message.to_vec() };
    let mut reader = Reader(&plain);
    let mut packets = Vec::new();
    while !reader.is_empty() {
        if packets.len() == MAX_PACKETS {
            return Err(WireError::Invalid("the batch has too many packets"));
        }
        let length = reader.var_u32()? as usize;
        let mut packet = Reader(reader.take(length)?);
        packets.push((packet.var_u32()? & PACKET_ID, packet.rest().to_vec()));
    }
    Ok(packets)
}

fn decompress(message: &[u8]) -> Result<Vec<u8>, WireError> {
    let (&method, data) = message.split_first().ok_or(WireError::Short)?;
    match method {
        UNCOMPRESSED => Ok(data.to_vec()),
        DEFLATED => {
            let mut plain = Vec::new();
            DeflateDecoder::new(data)
                .take(MAX_BATCH + 1)
                .read_to_end(&mut plain)
                .map_err(|_| WireError::Invalid("the batch does not decompress"))?;
            if plain.len() as u64 > MAX_BATCH {
                return Err(WireError::Invalid("the batch is too large"));
            }
            Ok(plain)
        }
        _ => Err(WireError::Invalid("unknown compression")),
    }
}
