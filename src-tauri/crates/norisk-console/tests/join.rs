mod support;

use norisk_console::discovery::{Body, Packet, WorldCard};
use norisk_console::{Bridge, BridgeError, Status};
use support::{card, destination, open_bridge, FakeConsole, PORT, WORLD};

async fn joins_with(protocol: u32) {
    let bridge = open_bridge().await;
    let mut status = bridge.status();
    assert_eq!(*status.borrow(), Status::Waiting);

    let console = FakeConsole::new(&bridge, protocol);
    let target = tokio::task::spawn_blocking(move || {
        let (world, _) = console.find_world();
        console.join(world)
    })
    .await
    .unwrap();

    assert_eq!(target, (WORLD.to_owned(), PORT));
    status.wait_for(|status| *status == Status::SentOn).await.unwrap();
}

#[tokio::test(flavor = "multi_thread")]
async fn a_console_with_26_70_is_sent_to_the_world() {
    joins_with(2259).await;
}

#[tokio::test(flavor = "multi_thread")]
async fn a_console_with_26_60_is_sent_to_the_world() {
    joins_with(2225).await;
}

#[tokio::test(flavor = "multi_thread")]
async fn a_console_sees_the_world_in_its_list() {
    let bridge = open_bridge().await;
    let (_, shown) = FakeConsole::new(&bridge, 2259).find_world();
    let nonce_length = 16;
    let end = shown.len() - nonce_length - 1;
    let expected = card().encode("0123456789abcdef");
    assert_eq!(shown.len(), expected.len());
    assert_eq!(shown[..end - 1], expected[..end - 1]);
    bridge.status().wait_for(|status| *status == Status::Found).await.unwrap();
}

#[tokio::test(flavor = "multi_thread")]
async fn a_broken_offer_ends_as_failed_and_the_next_one_works() {
    let bridge = open_bridge().await;
    let console = FakeConsole::new(&bridge, 2225);
    let (world, _) = console.find_world();
    console.send(Body::Message { recipient: world, text: "CONNECTREQUEST 1 nonsense".into() });
    bridge.status().wait_for(|status| *status == Status::Failed).await.unwrap();

    let target = tokio::task::spawn_blocking(move || console.join(world)).await.unwrap();
    assert_eq!(target.0, WORLD);
}

#[tokio::test(flavor = "multi_thread")]
async fn strangers_get_no_answer() {
    let bridge = open_bridge().await;
    let console = FakeConsole::new(&bridge, 2259);
    console.send_raw(b"hello");
    console.send_raw(&[0; 80]);
    console.send(Body::Message { recipient: 1, text: "CONNECTREQUEST 1 x".into() });
    assert!(console.hears_nothing());
    assert_eq!(*bridge.status().borrow(), Status::Waiting);
}

#[tokio::test(flavor = "multi_thread")]
async fn the_port_is_free_again_after_the_bridge_closed() {
    let bridge = open_bridge().await;
    let port = bridge.port();
    let second = Bridge::open(WorldCard { ..card() }, destination(), port).await;
    assert!(matches!(second, Err(BridgeError::PortTaken)));
    drop(bridge);
    for _ in 0..50 {
        if Bridge::open(card(), destination(), port).await.is_ok() {
            return;
        }
        tokio::time::sleep(std::time::Duration::from_millis(20)).await;
    }
    panic!("the port stayed taken");
}

#[tokio::test(flavor = "multi_thread")]
async fn closing_during_a_visit_frees_the_port_at_once() {
    let bridge = open_bridge().await;
    let port = bridge.port();
    let console = FakeConsole::new(&bridge, 2225);
    let (world, _) = console.find_world();
    console.offer(world, 1);
    bridge.status().wait_for(|status| *status == Status::Joining).await.unwrap();
    bridge.close().await;
    Bridge::open(card(), destination(), port).await.unwrap();
}

#[tokio::test(flavor = "multi_thread")]
async fn consoles_that_left_do_not_block_the_next_one() {
    let bridge = open_bridge().await;
    let console = FakeConsole::new(&bridge, 2225);
    let (world, _) = console.find_world();
    for connection in 1..=3 {
        console.offer(world, connection);
        console.receive();
    }
    let target = tokio::task::spawn_blocking(move || console.join(world)).await.unwrap();
    assert_eq!(target.0, WORLD);
}

#[tokio::test(flavor = "multi_thread")]
async fn several_consoles_join_at_the_same_time() {
    let bridge = open_bridge().await;
    let joins: Vec<_> = (0..4)
        .map(|_| {
            let console = FakeConsole::new(&bridge, 2259);
            tokio::task::spawn_blocking(move || {
                let (world, _) = console.find_world();
                console.join(world)
            })
        })
        .collect();
    for join in joins {
        assert_eq!(join.await.unwrap().0, WORLD);
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn broken_packets_and_offers_change_nothing() {
    let bridge = open_bridge().await;
    let console = FakeConsole::new(&bridge, 2225);
    let (world, _) = console.find_world();
    let offer = console.offer_text(1);
    let sealed = Packet { sender: 9, body: Body::Message { recipient: world, text: offer.clone() } }.seal();
    console.send_raw(&vec![7; 60_000]);
    for step in 0..400 {
        let mut packet = sealed.clone();
        packet.truncate(sealed.len() - step % sealed.len());
        let middle = packet.len() / 2;
        packet[middle] ^= step as u8;
        console.send_raw(&packet);
        let cut = offer.len() * step / 800;
        let text = format!("CONNECTREQUEST {} {}", step + 2, &offer[..cut]);
        console.send(Body::Message { recipient: world, text });
        tokio::time::sleep(std::time::Duration::from_millis(1)).await;
    }
    let next = FakeConsole::new(&bridge, 2225);
    let target = tokio::task::spawn_blocking(move || {
        let (world, _) = next.find_world();
        next.join(world)
    });
    assert_eq!(target.await.unwrap().0, WORLD);
}
