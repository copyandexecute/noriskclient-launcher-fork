use noriskclient_launcher_v3_lib::minecraft::dto::mcreal::{
    McRealId, McRealImage, McRealImageSlot,
};
use noriskclient_launcher_v3_lib::utils::mcreal_image_cache::{McRealImageCache, MAX_CACHED_VIDEOS};
use uuid::Uuid;

fn post() -> McRealId {
    McRealId::parse("65f1c2a3b4c5d6e7f8a9b0c1").unwrap()
}

fn image(blurred: bool) -> McRealImage {
    McRealImage {
        bytes: if blurred {
            b"blur".to_vec()
        } else {
            b"clear".to_vec()
        },
        blurred,
    }
}

#[tokio::test]
async fn a_clear_image_is_served_from_disk_afterwards() {
    let root = tempfile::tempdir().unwrap();
    let cache = McRealImageCache::new(root.path(), Uuid::new_v4(), false);

    assert!(cache
        .clear_image(&post(), McRealImageSlot::Primary)
        .await
        .is_none());
    let stored = cache
        .store(&post(), McRealImageSlot::Primary, &image(false))
        .await
        .unwrap();

    let served = cache
        .clear_image(&post(), McRealImageSlot::Primary)
        .await
        .unwrap();
    assert_eq!(served, stored);
    assert_eq!(std::fs::read(served).unwrap(), b"clear");
}

#[tokio::test]
async fn a_blurred_image_is_never_served_as_a_clear_one() {
    let root = tempfile::tempdir().unwrap();
    let cache = McRealImageCache::new(root.path(), Uuid::new_v4(), false);

    cache
        .store(&post(), McRealImageSlot::Primary, &image(true))
        .await
        .unwrap();

    assert!(cache
        .clear_image(&post(), McRealImageSlot::Primary)
        .await
        .is_none());
}

#[tokio::test]
async fn a_blurred_image_does_not_replace_a_clear_one() {
    let root = tempfile::tempdir().unwrap();
    let cache = McRealImageCache::new(root.path(), Uuid::new_v4(), false);

    cache
        .store(&post(), McRealImageSlot::Primary, &image(false))
        .await
        .unwrap();
    cache
        .store(&post(), McRealImageSlot::Primary, &image(true))
        .await
        .unwrap();

    let served = cache
        .clear_image(&post(), McRealImageSlot::Primary)
        .await
        .unwrap();
    assert_eq!(std::fs::read(served).unwrap(), b"clear");
}

#[tokio::test]
async fn another_account_does_not_get_my_unlocked_images() {
    let root = tempfile::tempdir().unwrap();
    let mine = McRealImageCache::new(root.path(), Uuid::new_v4(), false);
    let theirs = McRealImageCache::new(root.path(), Uuid::new_v4(), false);

    mine.store(&post(), McRealImageSlot::Primary, &image(false))
        .await
        .unwrap();

    assert!(theirs
        .clear_image(&post(), McRealImageSlot::Primary)
        .await
        .is_none());
}

#[tokio::test]
async fn staging_and_production_images_do_not_mix() {
    let root = tempfile::tempdir().unwrap();
    let account = Uuid::new_v4();
    let production = McRealImageCache::new(root.path(), account, false);
    let staging = McRealImageCache::new(root.path(), account, true);

    production
        .store(&post(), McRealImageSlot::Primary, &image(false))
        .await
        .unwrap();

    assert!(staging
        .clear_image(&post(), McRealImageSlot::Primary)
        .await
        .is_none());
}

#[tokio::test]
async fn the_two_images_of_a_post_are_kept_apart() {
    let root = tempfile::tempdir().unwrap();
    let cache = McRealImageCache::new(root.path(), Uuid::new_v4(), false);

    cache
        .store(&post(), McRealImageSlot::Primary, &image(false))
        .await
        .unwrap();

    assert!(cache
        .clear_image(&post(), McRealImageSlot::Secondary)
        .await
        .is_none());
}

fn numbered_post(number: usize) -> McRealId {
    McRealId::parse(&format!("{number:024x}")).unwrap()
}

#[tokio::test]
async fn a_video_is_served_from_disk_and_kept_apart_from_the_still() {
    let root = tempfile::tempdir().unwrap();
    let cache = McRealImageCache::new(root.path(), Uuid::new_v4(), false);

    assert!(cache.video(&post()).await.is_none());
    cache
        .store(&post(), McRealImageSlot::Primary, &image(false))
        .await
        .unwrap();
    cache.store_video(&post(), b"video".to_vec()).await.unwrap();

    let video = cache.video(&post()).await.unwrap();
    let still = cache
        .clear_image(&post(), McRealImageSlot::Primary)
        .await
        .unwrap();
    assert_eq!(std::fs::read(video).unwrap(), b"video");
    assert_eq!(std::fs::read(still).unwrap(), b"clear");
}

#[tokio::test]
async fn only_the_newest_videos_stay_on_disk() {
    let root = tempfile::tempdir().unwrap();
    let cache = McRealImageCache::new(root.path(), Uuid::new_v4(), false);
    cache
        .store(&post(), McRealImageSlot::Primary, &image(false))
        .await
        .unwrap();

    for number in 0..=MAX_CACHED_VIDEOS {
        cache
            .store_video(&numbered_post(number), b"video".to_vec())
            .await
            .unwrap();
        tokio::time::sleep(std::time::Duration::from_millis(10)).await;
    }

    assert!(cache.video(&numbered_post(0)).await.is_none());
    assert!(cache.video(&numbered_post(1)).await.is_some());
    assert!(cache
        .video(&numbered_post(MAX_CACHED_VIDEOS))
        .await
        .is_some());
    assert!(cache
        .clear_image(&post(), McRealImageSlot::Primary)
        .await
        .is_some());
}
