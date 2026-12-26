use super::class_file::{Annotation, AnnotationValue, ClassFile};
use super::fabric::{list, parse_json};
use super::facts::{JarFacts, JarSide, ModDescription};
use super::jar::{Budget, Jar};
use super::startup::Startup;
use std::io::{Read, Seek};
use toml::{Table, Value};

const MANIFESTS: [&str; 2] = ["META-INF/neoforge.mods.toml", "META-INF/mods.toml"];
const NESTED_JARS: &str = "META-INF/jarjar/metadata.json";
const EARLY_WINDOW_SERVICES: &str = "META-INF/services/net.neoforged.neoforgespi.earlywindow.";
const MOD_ANNOTATION: &str = "fml/common/Mod;";

struct ModClass {
    name: String,
    client_only: bool,
}

pub(super) fn describe<R: Read + Seek>(jar: &mut Jar<R>, budget: &mut Budget) -> Option<ModDescription> {
    let manifest = MANIFESTS
        .iter()
        .find_map(|name| jar.text(name, budget))
        .map(|text| text.parse::<Table>().unwrap_or_default());
    let nested_jars: Vec<String> = jar
        .text(NESTED_JARS, budget)
        .and_then(|text| parse_json(&text))
        .map(|metadata| {
            list(&metadata["jars"])
                .filter_map(|jar| jar["path"].as_str().map(str::to_string))
                .collect()
        })
        .unwrap_or_default();
    let mod_classes = mod_classes(jar, budget);
    if manifest.is_none() && nested_jars.is_empty() && mod_classes.is_empty() {
        return None;
    }

    let manifest = manifest.unwrap_or_default();
    let mut facts = facts_of(&manifest);
    let all_client = !mod_classes.is_empty() && mod_classes.iter().all(|class| class.client_only);
    let is_declared_client = manifest.get("clientSideOnly") == Some(&Value::Boolean(true)) || all_client;
    if is_declared_client {
        facts.side = JarSide::DeclaredClient;
    } else if jar.has_folder(EARLY_WINDOW_SERVICES) {
        facts.side = JarSide::LoadsClientCode;
    } else if mod_classes
        .iter()
        .filter(|class| !class.client_only)
        .any(|class| Startup::new(jar, budget).needs_client(&class.name, &[("<init>", None)]))
    {
        facts.side = JarSide::LoadsClientCode;
    }
    Some(ModDescription {
        facts,
        nested_jars,
        does_nothing_on_server: false,
    })
}

fn facts_of(manifest: &Table) -> JarFacts {
    let mods: Vec<&Value> = manifest.get("mods").and_then(Value::as_array).into_iter().flatten().collect();
    let mut facts = JarFacts {
        name: mods
            .first()
            .and_then(|entry| entry.get("displayName")?.as_str())
            .map(str::to_string),
        ids: mods
            .iter()
            .filter_map(|entry| entry.get("modId")?.as_str().map(str::to_string))
            .collect(),
        ..JarFacts::default()
    };

    let mut minecraft_sides = Vec::new();
    for dependency in dependencies(manifest) {
        let Some(id) = dependency.get("modId").and_then(Value::as_str) else {
            continue;
        };
        let is_client_only = text(dependency, "side").eq_ignore_ascii_case("client");
        if id == "minecraft" {
            minecraft_sides.push(is_client_only);
        }
        if is_client_only {
            continue;
        }
        let is_optional = dependency.get("mandatory") == Some(&Value::Boolean(false));
        match text(dependency, "type").to_ascii_lowercase().as_str() {
            "incompatible" | "discouraged" => {}
            "optional" => {
                facts.wants.insert(id.to_string());
            }
            "" if is_optional => {
                facts.wants.insert(id.to_string());
            }
            _ => {
                facts.needs.insert(id.to_string());
            }
        }
    }
    if !minecraft_sides.is_empty() && minecraft_sides.iter().all(|is_client_only| *is_client_only) {
        facts.side = JarSide::MaybeClient;
    }
    facts
}

fn text<'a>(entry: &'a Value, key: &str) -> &'a str {
    entry.get(key).and_then(Value::as_str).unwrap_or_default()
}

fn dependencies(manifest: &Table) -> impl Iterator<Item = &Value> {
    manifest
        .get("dependencies")
        .and_then(Value::as_table)
        .into_iter()
        .flat_map(Table::values)
        .filter_map(Value::as_array)
        .flatten()
}

fn mod_classes<R: Read + Seek>(jar: &mut Jar<R>, budget: &mut Budget) -> Vec<ModClass> {
    let mut found = Vec::new();
    for name in jar.class_names() {
        if budget.is_spent() {
            return Vec::new();
        }
        let Some(bytes) = jar.class_bytes(&name, budget) else {
            continue;
        };
        if memchr::memmem::find(&bytes, MOD_ANNOTATION.as_bytes()).is_none() {
            continue;
        }
        let Some(class) = ClassFile::parse(&bytes) else {
            continue;
        };
        let annotation = class
            .annotations
            .iter()
            .find(|annotation| annotation.type_name.ends_with(MOD_ANNOTATION));
        if let Some(annotation) = annotation {
            found.push(ModClass {
                client_only: is_client_only(annotation),
                name: class.name,
            });
        }
    }
    found
}

fn is_client_only(annotation: &Annotation) -> bool {
    annotation.values.iter().any(|(name, value)| match value {
        AnnotationValue::Flag(true) => name == "clientSideOnly",
        AnnotationValue::List(sides) if name == "dist" => {
            !sides.is_empty()
                && sides
                    .iter()
                    .all(|side| matches!(side, AnnotationValue::Name(side) if side == "CLIENT"))
        }
        _ => false,
    })
}
