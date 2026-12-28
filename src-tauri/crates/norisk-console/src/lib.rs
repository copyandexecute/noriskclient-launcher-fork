mod bridge;
pub mod discovery;
pub mod greeter;
mod recorded;
pub mod signal;
mod visit;
pub mod wire;

pub use bridge::{Bridge, BridgeError, Status, DISCOVERY_PORT};
pub use discovery::WorldCard;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Destination {
    pub host: String,
    pub port: u16,
}
