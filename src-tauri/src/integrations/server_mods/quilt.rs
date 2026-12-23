use super::fabric::{list, parse_json};
use super::facts::{JarFacts, JarSide, ModDescription};
use super::jar::{Budget, Jar};
use serde_json::Value;
use std::io::{Read, Seek};

pub(super) fn describe<R: Read + Seek>(jar: &mut Jar<R>, budget: &mut Budget) -> Option<ModDescription> {
    let manifest = parse_json(&jar.text("quilt.mod.json", budget)?)?;
    let loader = &manifest["quilt_loader"];
    let side = match manifest["minecraft"]["environment"].as_str() {
        Some("client") => JarSide::DeclaredClient,
        Some("dedicated_server") => JarSide::Server,
        _ if !loader["entrypoints"]["server_init"].is_null() => JarSide::Server,
        _ => JarSide::Unknown,
    };
    let (wants, needs): (Vec<_>, Vec<_>) =
        list(&loader["depends"]).partition(|dependency| dependency["optional"] == true);

    Some(ModDescription {
        facts: JarFacts {
            name: loader["metadata"]["name"].as_str().map(str::to_string),
            side,
            ids: loader["id"]
                .as_str()
                .map(str::to_string)
                .into_iter()
                .chain(list(&loader["provides"]).filter_map(id_of))
                .collect(),
            needs: needs.into_iter().filter_map(id_of).collect(),
            wants: wants.into_iter().filter_map(id_of).collect(),
        },
        nested_jars: list(&loader["jars"])
            .filter_map(|jar| jar.as_str().map(str::to_string))
            .collect(),
        does_nothing_on_server: false,
    })
}

fn id_of(dependency: &Value) -> Option<String> {
    let id = dependency.as_str().or_else(|| dependency["id"].as_str())?;
    Some(id.rsplit(':').next().unwrap_or(id).to_string())
}
