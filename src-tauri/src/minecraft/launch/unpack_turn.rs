use dashmap::DashMap;
use std::path::{Path, PathBuf};
use std::pin::Pin;
use std::sync::{Arc, Mutex, MutexGuard};
use std::task::{ready, Context, Poll};
use std::time::Duration;
use tokio::io::{AsyncRead, ReadBuf};
use tokio::sync::OwnedMutexGuard;

pub const MAX_UNPACK_TIME: Duration = Duration::from_secs(120);
const UNPACK_ENDED: [&[u8]; 3] = [b"SpongePowered MIXIN Subsystem", b"/ERROR]", b"[ERROR]"];
const LONGEST_MARKER: usize = UNPACK_ENDED[0].len();

#[derive(Default)]
pub struct UnpackTurns {
    folders: DashMap<PathBuf, Arc<tokio::sync::Mutex<()>>>,
}

impl UnpackTurns {
    pub async fn wait(&self, game_directory: &Path) -> UnpackTurn {
        let folder = tokio::fs::canonicalize(game_directory)
            .await
            .unwrap_or_else(|_| game_directory.to_path_buf());
        let turn = self.folders.entry(folder).or_default().clone();
        UnpackTurn(Arc::new(Mutex::new(Some(turn.lock_owned().await))))
    }
}

#[derive(Clone)]
pub struct UnpackTurn(Arc<Mutex<Option<OwnedMutexGuard<()>>>>);

impl UnpackTurn {
    pub fn end(&self) {
        self.held().take();
    }

    pub fn end_after(&self, limit: Duration) {
        let turn = self.clone();
        tokio::spawn(async move {
            tokio::time::sleep(limit).await;
            if turn.held().take().is_some() {
                log::warn!("The game did not report the end of unpacking, letting the next start continue");
            }
        });
    }

    fn is_over(&self) -> bool {
        self.held().is_none()
    }

    fn held(&self) -> MutexGuard<'_, Option<OwnedMutexGuard<()>>> {
        self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

pub struct WatchedOutput<R> {
    output: R,
    turn: Option<UnpackTurn>,
    unchecked: Vec<u8>,
}

impl<R> WatchedOutput<R> {
    pub fn new(output: R, turn: Option<UnpackTurn>) -> Self {
        Self { output, turn, unchecked: Vec::new() }
    }

    fn check(&mut self, read: &[u8]) {
        let Some(turn) = &self.turn else { return };
        self.unchecked.extend_from_slice(read);
        if turn.is_over() || reports_end(&self.unchecked) {
            turn.end();
            self.turn = None;
            self.unchecked = Vec::new();
            return;
        }
        let checked = self.unchecked.len().saturating_sub(LONGEST_MARKER - 1);
        self.unchecked.drain(..checked);
    }
}

impl<R: AsyncRead + Unpin> AsyncRead for WatchedOutput<R> {
    fn poll_read(mut self: Pin<&mut Self>, cx: &mut Context<'_>, buf: &mut ReadBuf<'_>) -> Poll<std::io::Result<()>> {
        let already_filled = buf.filled().len();
        ready!(Pin::new(&mut self.output).poll_read(cx, buf))?;
        self.check(&buf.filled()[already_filled..]);
        Poll::Ready(Ok(()))
    }
}

fn reports_end(output: &[u8]) -> bool {
    UNPACK_ENDED
        .iter()
        .any(|marker| output.windows(marker.len()).any(|part| part == *marker))
}
