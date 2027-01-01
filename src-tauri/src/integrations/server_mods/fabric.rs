use super::class_file::{Annotation, AnnotationValue};
use super::client_classes::is_client_class;
use super::facts::{JarFacts, JarSide, ModDescription};
use super::jar::{Budget, Jar};
use super::startup::Startup;
use serde_json::Value;
use std::collections::BTreeSet;
use std::io::{Read, Seek};

const SERVER_ENTRYPOINTS: [(&str, &str); 3] = [
    ("preLaunch", "onPreLaunch"),
    ("main", "onInitialize"),
    ("server", "onInitializeServer"),
];
const NO_ARGUMENTS: Option<&str> = Some("()V");
const MIXIN_ANNOTATION: &str = "Lorg/spongepowered/asm/mixin/Mixin;";

pub(super) fn describe<R: Read + Seek>(jar: &mut Jar<R>, budget: &mut Budget) -> Option<ModDescription> {
    let manifest = parse_json(&jar.text("fabric.mod.json", budget)?)?;
    let environment = manifest["environment"]
        .as_str()
        .or_else(|| manifest["side"].as_str())
        .unwrap_or("*");
    let side = match environment {
        "client" => JarSide::DeclaredClient,
        "server" => JarSide::Server,
        _ => side_of_entrypoints(&manifest["entrypoints"], jar, budget),
    };

    let mut ids: BTreeSet<String> = strings(&manifest["provides"]).collect();
    ids.extend(manifest["id"].as_str().map(str::to_string));
    let does_nothing_on_server = side == JarSide::DeclaredClient
        || (side == JarSide::Unknown && does_nothing_on_server(&manifest, jar, budget));

    Some(ModDescription {
        facts: JarFacts {
            name: manifest["name"].as_str().map(str::to_string),
            side,
            ids,
            needs: keys(&manifest["depends"]).collect(),
            wants: keys(&manifest["recommends"]).chain(keys(&manifest["suggests"])).collect(),
        },
        nested_jars: list(&manifest["jars"])
            .filter_map(|jar| jar["file"].as_str().map(str::to_string))
            .collect(),
        does_nothing_on_server,
    })
}

pub(super) fn parse_json(text: &str) -> Option<Value> {
    serde_json::from_str(text)
        .or_else(|_| serde_json::from_str(&text.replace(|c: char| c.is_control(), " ")))
        .ok()
}

pub(super) fn list(value: &Value) -> impl Iterator<Item = &Value> {
    value.as_array().into_iter().flatten()
}

pub(super) fn strings(value: &Value) -> impl Iterator<Item = String> + '_ {
    list(value).filter_map(|entry| entry.as_str().map(str::to_string))
}

fn keys(value: &Value) -> impl Iterator<Item = String> + '_ {
    value.as_object().into_iter().flat_map(|entries| entries.keys().cloned())
}

fn side_of_entrypoints<R: Read + Seek>(entrypoints: &Value, jar: &mut Jar<R>, budget: &mut Budget) -> JarSide {
    for (kind, method) in SERVER_ENTRYPOINTS {
        for entry in list(&entrypoints[kind]) {
            let Some(target) = entry.as_str().or_else(|| entry["value"].as_str()) else {
                continue;
            };
            let (class, named_method) = target.split_once("::").unwrap_or((target, method));
            let methods = [("<init>", NO_ARGUMENTS), (named_method, NO_ARGUMENTS)];
            if Startup::new(jar, budget).needs_client(&class.replace('.', "/"), &methods) {
                return JarSide::LoadsClientCode;
            }
        }
    }
    if list(&entrypoints["server"]).next().is_some() {
        return JarSide::Server;
    }
    JarSide::Unknown
}

fn does_nothing_on_server<R: Read + Seek>(manifest: &Value, jar: &mut Jar<R>, budget: &mut Budget) -> bool {
    let entrypoints: Vec<String> = keys(&manifest["entrypoints"]).collect();
    entrypoints.iter().any(|kind| kind == "client")
        && entrypoints
            .iter()
            .all(|kind| kind == "modmenu" || kind.contains("client"))
        && manifest["accessWidener"].is_null()
        && !jar.has_folder("data/")
        && list(&manifest["mixins"]).all(|config| changes_only_client(config, jar, budget))
}

fn changes_only_client<R: Read + Seek>(config: &Value, jar: &mut Jar<R>, budget: &mut Budget) -> bool {
    if config["environment"] == "client" {
        return true;
    }
    let mixins = config
        .as_str()
        .or_else(|| config["config"].as_str())
        .and_then(|file| jar.text(file, budget))
        .and_then(|text| parse_json(&text));
    let Some(mixins) = mixins else {
        return false;
    };
    let package = mixins["package"].as_str().unwrap_or_default().replace('.', "/");
    let mut server_mixins = strings(&mixins["mixins"]).chain(strings(&mixins["server"]));
    server_mixins.all(|mixin| {
        let class = format!("{package}/{}", mixin.replace('.', "/"));
        jar.class(&class, budget)
            .is_some_and(|class| targets_only_client(&class.annotations))
    })
}

fn targets_only_client(annotations: &[Annotation]) -> bool {
    let targets: Vec<&str> = annotations
        .iter()
        .filter(|annotation| annotation.type_name == MIXIN_ANNOTATION)
        .flat_map(|annotation| &annotation.values)
        .filter_map(|(_, value)| match value {
            AnnotationValue::List(targets) => Some(targets),
            _ => None,
        })
        .flatten()
        .filter_map(|target| match target {
            AnnotationValue::Text(name) => Some(name.as_str()),
            _ => None,
        })
        .collect();
    !targets.is_empty()
        && targets.iter().all(|target| {
            let name = target.trim_start_matches('L').trim_end_matches(';').replace('.', "/");
            is_client_class(&name)
        })
}
