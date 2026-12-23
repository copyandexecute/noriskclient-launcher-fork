use noriskclient_launcher_v3_lib::minecraft::dto::cosmetic_outfit::Wardrobe;

const WINGS: &str = "26a4fcde-de39-4ff0-8ea1-786582b7d8ee";
const HALO: &str = "0f3c1a2b-9d8e-4f7a-b6c5-d4e3f2a1b0c9";
const RENTED: &str = "7d1f9a52-3b6c-4c8e-9f20-1a2b3c4d5e6f";
const NOW: i64 = 1_800_000_000_000;

fn wardrobe(rented_until: i64) -> Wardrobe {
    serde_json::from_value(serde_json::json!({
        "cosmeticUser": {
            "_id": "00000000-0000-0000-0000-000000000001",
            "currentOutfit": "676400000000000000000002",
            "ownedItems": [WINGS, RENTED],
            "temporaryItemInformation": {RENTED: {"expiresAt": rented_until, "isDiscounted": false}},
        },
        "shopUser": {},
        "outfits": [{
            "_id": "676400000000000000000002",
            "ownerId": "00000000-0000-0000-0000-000000000001",
            "name": "Winter",
            "cosmeticSettings": {WINGS: {"scale": 1.0}, HALO: {}, RENTED: {}},
            "customCapeHash": "abc",
            "overwriteSkin": false,
        }],
    }))
    .unwrap()
}

fn worn(rented_until: i64) -> Vec<String> {
    let wardrobe = wardrobe(rented_until);
    wardrobe.cosmetic_user.wearable(&wardrobe.outfits[0].outfit, NOW).owned_cosmetics
}

#[test]
fn an_outfit_keeps_its_name_id_and_cape() {
    let wardrobe = wardrobe(NOW);
    let outfit = &wardrobe.outfits[0];
    assert_eq!((outfit.name.as_str(), &outfit.id), ("Winter", &wardrobe.cosmetic_user.current_outfit));
    assert_eq!(outfit.outfit.custom_cape_hash.as_deref(), Some("abc"));
}

#[test]
fn cosmetics_the_player_does_not_own_are_not_worn() {
    assert_eq!(worn(NOW + 1), [WINGS, RENTED]);
}

#[test]
fn a_rented_cosmetic_ends_with_its_time() {
    assert_eq!(worn(NOW - 1), [WINGS]);
}
