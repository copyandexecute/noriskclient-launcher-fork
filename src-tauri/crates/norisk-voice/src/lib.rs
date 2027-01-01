pub mod audio;
pub mod call;
pub mod codec;
pub mod control;
#[cfg(feature = "game-control")]
pub mod game_control;
pub mod jitter;
pub mod resample;
pub mod session;
pub mod view;
pub mod wire;

#[cfg(any(feature = "desktop-audio", target_os = "android", target_os = "ios"))]
pub mod audio_thread;
#[cfg(target_os = "android")]
#[path = "android.rs"]
pub mod device;
#[cfg(target_os = "ios")]
#[path = "ios.rs"]
pub mod device;
#[cfg(all(feature = "desktop-audio", not(any(target_os = "android", target_os = "ios"))))]
#[path = "desktop.rs"]
pub mod device;
