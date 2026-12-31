use noriskclient_launcher_v3_lib::minecraft::api::cosmetic_pack_api::{
    merge_settings, particle_entries_for, CosmeticAssetUrlsDto, ParsedPack, ResolvedCosmeticDto,
};
use noriskclient_launcher_v3_lib::minecraft::dto::cosmetic_outfit::{CosmeticSettings, Vector3f};
use serde_json::{json, Value};

fn meta() -> Value {
    json!({
        "type": "HAT",
        "defaultSettings": {
            "scale": 1.0,
            "offset": { "x": 0.0, "y": 0.25, "z": 0.0 },
            "color": null
        },
        "features": [
            { "range": { "start": -0.5, "endInclusive": 1.5 }, "type": "Y_AXIS" },
            { "range": { "start": 0.0, "endInclusive": 1.0 }, "type": "SCALABLE" },
            { "range": { "start": -1.0, "endInclusive": 1.0 }, "type": "Y_AXIS", "additionalType": "Z_AXIS" }
        ]
    })
}

fn settings(scale: Option<f64>, offset: Option<(f64, f64, f64)>) -> CosmeticSettings {
    CosmeticSettings {
        scale,
        offset: offset.map(|(x, y, z)| Vector3f { x, y, z }),
        ..Default::default()
    }
}

fn resolved(meta: &Value) -> (f64, [f64; 3]) {
    let ds = &meta["defaultSettings"];
    (
        ds["scale"].as_f64().unwrap(),
        [
            ds["offset"]["x"].as_f64().unwrap(),
            ds["offset"]["y"].as_f64().unwrap(),
            ds["offset"]["z"].as_f64().unwrap(),
        ],
    )
}

#[test]
fn without_player_settings_meta_is_untouched() {
    let before = meta();
    assert_eq!(merge_settings(before.clone(), None), before);
}

#[test]
fn deltas_inside_range_are_added_to_defaults() {
    let merged = merge_settings(meta(), Some(&settings(Some(0.5), Some((0.0, 1.0, -0.5)))));
    assert_eq!(resolved(&merged), (1.5, [0.0, 1.25, -0.5]));
}

#[test]
fn values_outside_range_are_ignored_per_axis() {
    let merged = merge_settings(meta(), Some(&settings(Some(5.0), Some((0.0, 2.0, 0.0)))));
    assert_eq!(resolved(&merged), (1.0, [0.0, 0.25, 0.0]));
}

#[test]
fn axis_without_feature_is_ignored() {
    let merged = merge_settings(meta(), Some(&settings(None, Some((0.7, 0.0, 0.0)))));
    assert_eq!(resolved(&merged), (1.0, [0.0, 0.25, 0.0]));
}

#[test]
fn missing_player_values_count_as_zero() {
    let merged = merge_settings(meta(), Some(&CosmeticSettings::default()));
    assert_eq!(resolved(&merged), (1.0, [0.0, 0.25, 0.0]));
}

#[test]
fn unknown_feature_slots_are_skipped() {
    let mut meta = meta();
    meta["features"]
        .as_array_mut()
        .unwrap()
        .push(json!({ "range": { "start": 0.0, "endInclusive": 9.0 }, "type": "ROTATION" }));
    let merged = merge_settings(meta, Some(&settings(Some(0.5), None)));
    assert_eq!(resolved(&merged), (1.5, [0.0, 0.25, 0.0]));
}

#[test]
fn player_color_replaces_default_color() {
    let mut player = settings(None, None);
    player.color = Some(json!({ "red": 1.0, "green": 0.5, "blue": 0.0 }));
    let merged = merge_settings(meta(), Some(&player));
    assert_eq!(merged["defaultSettings"]["color"]["green"], json!(0.5));
}

fn pack(paths: &[&str]) -> ParsedPack {
    ParsedPack {
        by_uuid: Default::default(),
        hash_by_path: Default::default(),
        paths: paths.iter().map(|p| p.to_string()).collect(),
    }
}

#[test]
fn a_cosmetic_only_gets_the_particles_of_its_own_folder() {
    let dir = "cosmetics/accessories/sleeve/";
    let parsed = pack(&[
        "cosmetics/accessories/sleeve/sleeve.particle.json",
        "cosmetics/accessories/sleeve/variants/legs/legs.particle.json",
        "cosmetics/accessories/sleeve/variants/legs/legs_ash.particle.json",
    ]);

    let entries = particle_entries_for("norisk-prod", dir, &parsed);

    assert_eq!(entries.len(), 1);
    assert!(entries[0].json_url.contains("sleeve/sleeve.particle.json"));
}

fn cosmetic(id: &str, metadata_json: Value) -> ResolvedCosmeticDto {
    ResolvedCosmeticDto {
        cosmetic_id: id.to_string(),
        name: "Beanie".to_string(),
        cosmetic_type: "HAT".to_string(),
        urls: CosmeticAssetUrlsDto {
            geo: String::new(),
            texture: String::new(),
            animation: None,
            metadata_json,
            mcmeta: None,
            particle_data: None,
        },
    }
}

#[test]
fn a_color_variant_is_sold_as_its_parent() {
    let (green, parent) = ("998a590d-2a77-492c-a2b9-48b7e8597846", "dccea335-1a4c-4494-8a9f-b0f80e4913b7");
    let variant = cosmetic(green, json!({ "variant": { "parentId": parent } }));
    assert_eq!(variant.shop_id().unwrap().to_string(), parent);
    assert_eq!(cosmetic(parent, json!({ "variant": null })).shop_id().unwrap().to_string(), parent);
    assert!(cosmetic("local-test", json!({})).shop_id().is_none());
}
