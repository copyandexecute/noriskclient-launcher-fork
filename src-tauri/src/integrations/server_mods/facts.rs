use super::jar::{Budget, Jar};
use super::{fabric, forge, quilt};
use crate::state::profile_state::ModLoader;
use std::collections::BTreeSet;
use std::fs::File;
use std::io::{BufReader, Read, Seek};
use std::path::Path;

const MAX_NESTING: usize = 3;
const MAX_NESTED_JARS: usize = 256;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum JarSide {
    #[default]
    Unknown,
    Server,
    DeclaredClient,
    LoadsClientCode,
    OnlyClientEntry,
    MaybeClient,
}

#[derive(Debug, Clone, Default)]
pub struct JarFacts {
    pub name: Option<String>,
    pub side: JarSide,
    pub ids: BTreeSet<String>,
    pub needs: BTreeSet<String>,
    pub wants: BTreeSet<String>,
}

#[derive(Default)]
pub(super) struct ModDescription {
    pub facts: JarFacts,
    pub nested_jars: Vec<String>,
    pub does_nothing_on_server: bool,
}

type Describe<R> = fn(&mut Jar<R>, &mut Budget) -> Option<ModDescription>;

pub fn read_jar_facts(path: &Path, loader: ModLoader) -> JarFacts {
    File::open(path)
        .ok()
        .and_then(|file| Jar::open(BufReader::new(file)))
        .map(|mut jar| {
            let mut nested_left = MAX_NESTED_JARS;
            describe_with_nested(&mut jar, loader, &mut Budget::new(), 0, &mut nested_left)
        })
        .map(finish)
        .unwrap_or_default()
}

fn finish(description: ModDescription) -> JarFacts {
    let mut facts = description.facts;
    if facts.side == JarSide::Unknown && description.does_nothing_on_server {
        facts.side = JarSide::OnlyClientEntry;
    }
    facts
}

fn describers<R: Read + Seek>(loader: ModLoader) -> [Describe<R>; 3] {
    match loader {
        ModLoader::Quilt => [quilt::describe, fabric::describe, forge::describe],
        ModLoader::Forge | ModLoader::NeoForge => [forge::describe, fabric::describe, quilt::describe],
        ModLoader::Fabric | ModLoader::Vanilla => [fabric::describe, quilt::describe, forge::describe],
    }
}

fn describe_with_nested<R: Read + Seek>(
    jar: &mut Jar<R>,
    loader: ModLoader,
    budget: &mut Budget,
    depth: usize,
    nested_left: &mut usize,
) -> ModDescription {
    let mut description = describers(loader)
        .into_iter()
        .find_map(|describe| describe(jar, budget))
        .unwrap_or_default();

    if depth < MAX_NESTING {
        for name in std::mem::take(&mut description.nested_jars) {
            if *nested_left == 0 || budget.is_spent() {
                description.does_nothing_on_server = false;
                break;
            }
            *nested_left -= 1;
            let Some(mut nested) = jar.nested(&name, budget) else {
                description.does_nothing_on_server = false;
                continue;
            };
            let inner = describe_with_nested(&mut nested, loader, budget, depth + 1, nested_left);
            description.does_nothing_on_server &=
                inner.does_nothing_on_server || inner.facts.ids.is_empty();
            description.facts.ids.extend(inner.facts.ids);
            description.facts.needs.extend(inner.facts.needs);
            description.facts.wants.extend(inner.facts.wants);
        }
    }

    let own_ids = &description.facts.ids;
    description.facts.needs.retain(|id| !own_ids.contains(id));
    description.facts.wants.retain(|id| !own_ids.contains(id));
    description
}
