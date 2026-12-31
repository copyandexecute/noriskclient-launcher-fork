use super::mod_resolver::{is_named_jar_with, TargetMod};
use crate::integrations::fabric_manifest::FabricManifest;
use log::info;
use std::path::PathBuf;

const ROXY_PACKAGE: &str = "net/rasanovum/roxy/";
const VOXY: &str = "voxy";

pub async fn take_voxy(mods: &mut Vec<TargetMod>, loose_jars: &[PathBuf]) -> Vec<TargetMod> {
    if !has_roxy(mods, loose_jars).await {
        return Vec::new();
    }
    let mut taken = Vec::new();
    for entry in std::mem::take(mods) {
        if is_voxy(&entry).await {
            info!("{} is loaded by Roxy", entry.filename);
            taken.push(entry);
        } else {
            mods.push(entry);
        }
    }
    taken
}

async fn has_roxy(mods: &[TargetMod], loose_jars: &[PathBuf]) -> bool {
    for jar in mods.iter().map(|entry| &entry.cache_path).chain(loose_jars) {
        if is_named_jar_with(jar, "roxy", ROXY_PACKAGE).await {
            return true;
        }
    }
    false
}

async fn is_voxy(entry: &TargetMod) -> bool {
    entry.filename.to_ascii_lowercase().contains(VOXY)
        && FabricManifest::read(&entry.cache_path)
            .await
            .is_some_and(|manifest| manifest.has_id(VOXY))
}
