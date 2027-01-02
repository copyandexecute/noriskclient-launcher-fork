use crate::config::{ProjectDirsExt, LAUNCHER_DIRECTORY};
use crate::error::{AppError, Result};
use crate::state::post_init::PostInitializationHandler;
use crate::utils::file_utils::read_file_content_lossy;
use crate::utils::mc_utils::{ensure_minecraft_skin, has_slim_arms, skin_pixels};
use async_trait::async_trait;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use log::{debug, error, info, trace, warn};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tokio::fs;
use tokio::sync::{Mutex, RwLock};

const SKINS_FILENAME: &str = "minecraft_skins.json";
const SKIN_FOLDER: &str = "skins";
const MAX_SKIN_FILE_BYTES: u64 = 1024 * 1024;

/// Represents a Minecraft skin stored in the local database
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MinecraftSkin {
    /// Unique identifier for the skin
    pub id: String,
    /// Display name of the skin
    pub name: String,
    /// Base64 encoded skin data
    pub base64_data: String,
    /// Skin variant: "slim" (Alex) or "classic" (Steve)
    pub variant: String,
    /// Optional description
    #[serde(default)]
    pub description: String,
    /// Timestamp when the skin was added
    #[serde(default = "chrono::Utc::now")]
    pub added_at: chrono::DateTime<chrono::Utc>,
}

/// Container for all stored skins
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SkinDatabase {
    /// List of stored skins
    #[serde(default)]
    pub skins: Vec<MinecraftSkin>,
    #[serde(default)]
    pub folder_files: BTreeMap<String, String>,
}

#[derive(Debug, Default, Serialize)]
pub struct SkinFolderImport {
    pub added: Vec<MinecraftSkin>,
    pub unreadable: Vec<String>,
}

/// Manager for handling Minecraft skin storage
pub struct SkinManager {
    /// The skin database, protected by a read-write lock
    skins: Arc<RwLock<SkinDatabase>>,
    /// Path to the skin database file
    skins_path: PathBuf,
    /// Lock for synchronizing save operations
    save_lock: Mutex<()>,
    folder_lock: Mutex<()>,
}

impl SkinManager {
    /// Create a new skin manager
    pub fn new(skins_path: PathBuf) -> Result<Self> {
        trace!(
            "SkinManager: Initializing with path: {:?} (skins loading deferred)",
            skins_path
        );
        Ok(Self {
            skins: Arc::new(RwLock::new(SkinDatabase::default())),
            skins_path,
            save_lock: Mutex::new(()),
            folder_lock: Mutex::new(()),
        })
    }

    /// Load skins from the database file
    async fn load_skins_internal(&self) -> Result<()> {
        if !self.skins_path.exists() {
            info!("Skins database file not found, using empty database");
            // Save the empty database
            self.save_skins().await?;
            return Ok(());
        }

        trace!("Loading skins database from: {:?}", self.skins_path);
        let skins_data = read_file_content_lossy(&self.skins_path).await?;

        match serde_json::from_str::<SkinDatabase>(&skins_data) {
            Ok(loaded_skins) => {
                info!(
                    "Successfully loaded skins database with {} skins",
                    loaded_skins.skins.len()
                );

                // Update the stored skins
                let mut skins = self.skins.write().await;
                *skins = loaded_skins;
            }
            Err(e) => {
                error!("Failed to parse skins database file: {}", e);
                warn!("Using empty skins database and saving it");
                // Save the empty database to repair the file
                self.save_skins().await?;
            }
        }

        Ok(())
    }

    /// Save skins to the database file
    async fn save_skins(&self) -> Result<()> {
        let _guard = self.save_lock.lock().await;
        debug!("Acquired save lock, proceeding to save skins database...");

        // Ensure directory exists
        if let Some(parent_dir) = self.skins_path.parent() {
            if !parent_dir.exists() {
                fs::create_dir_all(parent_dir).await.map_err(AppError::file_access(parent_dir))?;
                info!(
                    "Created directory for skins database file: {:?}",
                    parent_dir
                );
            }
        }

        let skins = self.skins.read().await;
        let skins_data = serde_json::to_string_pretty(&*skins)?;

        fs::write(&self.skins_path, skins_data).await.map_err(AppError::file_access(&self.skins_path))?;
        info!(
            "Successfully saved skins database to: {:?}",
            self.skins_path
        );

        Ok(())
    }

    /// Get all skins from the database
    pub async fn get_all_skins(&self) -> Vec<MinecraftSkin> {
        debug!("Getting all skins from database");
        let skins = self.skins.read().await.skins.clone();
        debug!("Retrieved {} skins from database", skins.len());
        skins
    }

    /// Get a skin by its ID
    pub async fn get_skin_by_id(&self, id: &str) -> Option<MinecraftSkin> {
        debug!("Getting skin with ID: {}", id);
        let skins = self.skins.read().await;
        let skin = skins.skins.iter().find(|skin| skin.id == id).cloned();

        if skin.is_some() {
            debug!("Found skin with ID: {}", id);
        } else {
            debug!("No skin found with ID: {}", id);
        }

        skin
    }

    /// Add a new skin to the database
    pub async fn add_skin(&self, skin: MinecraftSkin) -> Result<()> {
        let mut skins = self.skins.write().await;

        // Check if a skin with this ID already exists
        if let Some(index) = skins.skins.iter().position(|s| s.id == skin.id) {
            // Replace the existing skin
            skins.skins[index] = skin;
            info!("Updated existing skin with ID: {}", skins.skins[index].id);
        } else {
            // Add the new skin
            skins.skins.push(skin);
            info!("Added new skin, total count: {}", skins.skins.len());
        }

        // Save the updated database
        drop(skins); // Release the write lock before saving
        self.save_skins().await?;

        Ok(())
    }

    pub async fn import_folder(&self, folder: &Path) -> Result<SkinFolderImport> {
        let _guard = self.folder_lock.lock().await;
        let files = list_skin_files(folder).await?;
        let (known_files, mut known_pixels) = {
            let database = self.skins.read().await;
            if database.folder_files == files {
                return Ok(SkinFolderImport::default());
            }
            let pixels: Vec<_> = database.skins.iter().filter_map(|skin| skin_pixels(&skin.base64_data)).collect();
            (database.folder_files.clone(), pixels)
        };

        let mut import = SkinFolderImport::default();
        for (name, _) in files.iter().filter(|(name, stamp)| known_files.get(*name) != Some(*stamp)) {
            let Some((skin, pixels)) = read_skin_file(&folder.join(name)).await else {
                import.unreadable.push(name.clone());
                continue;
            };
            if !known_pixels.contains(&pixels) {
                known_pixels.push(pixels);
                import.added.push(skin);
            }
        }

        let mut database = self.skins.write().await;
        database.folder_files = files;
        database.skins.extend(import.added.iter().cloned());
        drop(database);
        self.save_skins().await?;
        Ok(import)
    }

    /// Remove a skin from the database
    pub async fn remove_skin(&self, id: &str) -> Result<bool> {
        let mut skins = self.skins.write().await;

        let initial_len = skins.skins.len();
        skins.skins.retain(|skin| skin.id != id);

        let removed = skins.skins.len() < initial_len;

        if removed {
            info!("Removed skin with ID: {}", id);
            // Save the updated database
            drop(skins); // Release the write lock before saving
            self.save_skins().await?;
        } else {
            info!("No skin found with ID: {}", id);
        }

        Ok(removed)
    }

    /// Update skin properties (name and variant)
    pub async fn update_skin_properties(
        &self,
        id: &str,
        name: String,
        variant: String,
    ) -> Result<Option<MinecraftSkin>> {
        debug!("Updating skin properties for ID: {}", id);
        debug!("New name: {}, New variant: {}", name, variant);

        let mut skins = self.skins.write().await;

        // Find the skin with the given ID
        if let Some(index) = skins.skins.iter().position(|s| s.id == id) {
            // Update the skin properties
            skins.skins[index].name = name;
            skins.skins[index].variant = variant;

            let updated_skin = skins.skins[index].clone();
            debug!("Successfully updated skin properties for ID: {}", id);

            // Save the updated database
            drop(skins); // Release the write lock before saving
            self.save_skins().await?;

            Ok(Some(updated_skin))
        } else {
            debug!("No skin found with ID: {}", id);
            Ok(None)
        }
    }
}

async fn list_skin_files(folder: &Path) -> Result<BTreeMap<String, String>> {
    let mut files = BTreeMap::new();
    let mut entries = match fs::read_dir(folder).await {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(files),
        Err(e) => return Err(AppError::file_access(folder)(e)),
    };
    while let Some(entry) = entries.next_entry().await.map_err(AppError::file_access(folder))? {
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') || !name.to_ascii_lowercase().ends_with(".png") {
            continue;
        }
        let Ok(metadata) = fs::metadata(entry.path()).await else {
            continue;
        };
        if metadata.is_file() {
            files.insert(name, file_stamp(&metadata));
        }
    }
    Ok(files)
}

fn file_stamp(metadata: &std::fs::Metadata) -> String {
    let modified = metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |age| age.as_millis());
    format!("{}-{}", metadata.len(), modified)
}

async fn read_skin_file(path: &Path) -> Option<(MinecraftSkin, image::RgbaImage)> {
    if fs::metadata(path).await.ok()?.len() > MAX_SKIN_FILE_BYTES {
        return None;
    }
    let base64_data = BASE64.encode(fs::read(path).await.ok()?);
    ensure_minecraft_skin(&base64_data).ok()?;
    let pixels = skin_pixels(&base64_data)?;
    let variant = if has_slim_arms(&pixels) { "slim" } else { "classic" };
    let skin = MinecraftSkin {
        id: uuid::Uuid::new_v4().to_string(),
        name: path.file_stem()?.to_string_lossy().into_owned(),
        base64_data,
        variant: variant.to_string(),
        description: String::new(),
        added_at: chrono::Utc::now(),
    };
    Some((skin, pixels))
}

#[async_trait]
impl PostInitializationHandler for SkinManager {
    async fn on_state_ready(&self, _app_handle: Arc<tauri::AppHandle>) -> Result<()> {
        trace!("SkinManager: on_state_ready called. Loading skins...");
        self.load_skins_internal().await?;
        trace!("SkinManager: Successfully loaded skins in on_state_ready.");
        Ok(())
    }
}

/// Get the default path for the skins database file
pub fn default_skins_path() -> PathBuf {
    LAUNCHER_DIRECTORY.root_dir().join(SKINS_FILENAME)
}

pub fn default_skin_folder() -> PathBuf {
    LAUNCHER_DIRECTORY.root_dir().join(SKIN_FOLDER)
}
