use super::mod_resolver::TargetMod;
use crate::integrations::fabric_manifest::FabricManifest;
use futures::stream::{iter, StreamExt};
use log::info;

const LIBRARIES_THAT_READ_THE_MODS_FOLDER: [&str; 1] = ["majruszlibrary"];
const JARS_AT_ONCE: usize = 16;

pub async fn find(mods: &[TargetMod]) -> Vec<TargetMod> {
    iter(mods.to_vec())
        .map(|entry| async move { reads_the_mods_folder(&entry).await.then_some(entry) })
        .buffered(JARS_AT_ONCE)
        .filter_map(|found| async move { found })
        .inspect(|entry| info!("{} looks for itself in the mods folder", entry.filename))
        .collect()
        .await
}

async fn reads_the_mods_folder(entry: &TargetMod) -> bool {
    FabricManifest::read(&entry.cache_path)
        .await
        .is_some_and(|manifest| LIBRARIES_THAT_READ_THE_MODS_FOLDER.iter().any(|library| manifest.is_or_needs(library)))
}
