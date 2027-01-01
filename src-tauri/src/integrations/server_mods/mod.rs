mod class_file;
mod client_classes;
mod fabric;
mod facts;
mod forge;
mod jar;
mod quilt;
mod startup;

pub use facts::{read_jar_facts, JarFacts, JarSide};

use serde::Serialize;
use std::collections::BTreeSet;

const ALWAYS_KEPT_LIBRARIES: [&str; 7] = [
    "fabric-api",
    "fabric",
    "fabric_api",
    "forgified_fabric_api",
    "quilted_fabric_api",
    "connector",
    "connectormod",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ServerSupport {
    Unknown,
    Unsupported,
    Supported,
}

impl ServerSupport {
    pub fn from_modrinth(server_side: &str) -> Self {
        match server_side {
            "unsupported" => Self::Unsupported,
            "required" | "optional" => Self::Supported,
            _ => Self::Unknown,
        }
    }
}

#[derive(Debug, Clone)]
pub struct ServerCandidate {
    pub file_name: String,
    pub name: String,
    pub facts: JarFacts,
    pub modrinth: ServerSupport,
    pub is_library: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ServerModReason {
    ClientOnlyMod,
    ClientOnlyModrinth,
    LoadsClientCode,
    OnlyClientEntry,
    UnneededLibrary,
    MaybeClientOnly,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ServerModChoice {
    pub file_name: String,
    pub name: String,
    pub reason: ServerModReason,
    pub left_out: bool,
    pub needs: Vec<String>,
}

pub fn choose_server_mods(candidates: &[ServerCandidate]) -> Vec<ServerModChoice> {
    let mut reasons: Vec<Option<ServerModReason>> = candidates.iter().map(client_only_reason).collect();
    keep_needed_mods(candidates, &mut reasons);
    leave_out_unneeded_libraries(candidates, &mut reasons);

    let mut choices: Vec<ServerModChoice> = candidates
        .iter()
        .zip(&reasons)
        .filter_map(|(candidate, reason)| {
            Some(ServerModChoice {
                file_name: candidate.file_name.clone(),
                name: candidate.name.clone(),
                reason: reason.or_else(|| doubt(candidate))?,
                left_out: reason.is_some(),
                needs: Vec::new(),
            })
        })
        .collect();

    let left_out: Vec<&ServerCandidate> = candidates
        .iter()
        .zip(&reasons)
        .filter_map(|(candidate, reason)| reason.map(|_| candidate))
        .collect();
    for choice in &mut choices {
        let Some(candidate) = candidates.iter().find(|entry| entry.file_name == choice.file_name) else {
            continue;
        };
        choice.needs = left_out
            .iter()
            .filter(|other| other.file_name != choice.file_name)
            .filter(|other| overlaps(&candidate.facts.needs, &other.facts.ids))
            .map(|other| other.file_name.clone())
            .collect();
    }
    choices.sort_by_key(|choice| (!choice.left_out, choice.name.to_lowercase()));
    choices
}

fn client_only_reason(candidate: &ServerCandidate) -> Option<ServerModReason> {
    match (candidate.facts.side, candidate.modrinth) {
        (JarSide::DeclaredClient, _) => Some(ServerModReason::ClientOnlyMod),
        (JarSide::LoadsClientCode, _) => Some(ServerModReason::LoadsClientCode),
        (JarSide::Server, _) => None,
        (_, ServerSupport::Unsupported) => Some(ServerModReason::ClientOnlyModrinth),
        (JarSide::OnlyClientEntry, ServerSupport::Unknown) => Some(ServerModReason::OnlyClientEntry),
        _ => None,
    }
}

fn doubt(candidate: &ServerCandidate) -> Option<ServerModReason> {
    let is_doubtful = candidate.facts.side == JarSide::MaybeClient && candidate.modrinth == ServerSupport::Unknown;
    is_doubtful.then_some(ServerModReason::MaybeClientOnly)
}

fn keep_needed_mods(candidates: &[ServerCandidate], reasons: &mut [Option<ServerModReason>]) {
    loop {
        let needed = ids_of_kept(candidates, reasons, |facts| facts.needs.iter());
        let available = ids_of_kept(candidates, reasons, |facts| facts.ids.iter());
        let missing: BTreeSet<String> = needed.difference(&available).cloned().collect();
        let mut changed = false;
        for (candidate, reason) in candidates.iter().zip(reasons.iter_mut()) {
            if reason.is_some() && overlaps(&missing, &candidate.facts.ids) {
                *reason = None;
                changed = true;
            }
        }
        if !changed {
            return;
        }
    }
}

fn leave_out_unneeded_libraries(candidates: &[ServerCandidate], reasons: &mut [Option<ServerModReason>]) {
    loop {
        let used = ids_of_kept(candidates, reasons, |facts| facts.needs.iter().chain(&facts.wants));
        let only_client: BTreeSet<String> = candidates
            .iter()
            .zip(reasons.iter())
            .filter(|(_, reason)| reason.is_some())
            .flat_map(|(candidate, _)| candidate.facts.needs.iter().cloned())
            .collect();
        let next = candidates.iter().zip(reasons.iter_mut()).find(|(candidate, reason)| {
            let ids = &candidate.facts.ids;
            reason.is_none()
                && candidate.is_library
                && !ALWAYS_KEPT_LIBRARIES.iter().any(|id| ids.contains(*id))
                && overlaps(ids, &only_client)
                && !overlaps(ids, &used)
        });
        let Some((_, reason)) = next else {
            return;
        };
        *reason = Some(ServerModReason::UnneededLibrary);
    }
}

fn ids_of_kept<'a, I: Iterator<Item = &'a String>>(
    candidates: &'a [ServerCandidate],
    reasons: &[Option<ServerModReason>],
    ids: impl Fn(&'a JarFacts) -> I,
) -> BTreeSet<String> {
    candidates
        .iter()
        .zip(reasons)
        .filter(|(_, reason)| reason.is_none())
        .flat_map(|(candidate, _)| ids(&candidate.facts))
        .cloned()
        .collect()
}

fn overlaps(left: &BTreeSet<String>, right: &BTreeSet<String>) -> bool {
    left.iter().any(|id| right.contains(id))
}
