use noriskclient_launcher_v3_lib::utils::gpu_preference::{registry_name, with_high_performance};
use std::path::Path;

#[test]
fn high_performance_replaces_only_the_graphics_card_choice() {
    assert_eq!(with_high_performance(""), "GpuPreference=2;");
    assert_eq!(with_high_performance("GpuPreference=1;"), "GpuPreference=2;");
    assert_eq!(
        with_high_performance("GpuPreference=0;SwapEffectUpgradeEnable=1;"),
        "SwapEffectUpgradeEnable=1;GpuPreference=2;"
    );
}

#[test]
fn windows_finds_java_by_its_plain_path() {
    assert_eq!(registry_name(Path::new(r"\\?\C:\java/bin\javaw.exe")), r"C:\java\bin\javaw.exe");
}

#[cfg(target_os = "linux")]
mod linux {
    use noriskclient_launcher_v3_lib::utils::gpu_preference::{high_performance_env, RenderDevice};

    fn device(driver: &str, pci_address: &str, video_memory: u64) -> RenderDevice {
        RenderDevice { driver: driver.into(), pci_address: pci_address.into(), video_memory }
    }

    #[test]
    fn a_single_card_changes_nothing() {
        assert!(high_performance_env(&[device("nvidia", "0000:01:00.0", 0)]).is_empty());
    }

    #[test]
    fn nvidia_wins_over_the_integrated_card() {
        let env = high_performance_env(&[device("i915", "0000:00:02.0", 0), device("nvidia", "0000:01:00.0", 0)]);
        assert!(env.contains(&("__GLX_VENDOR_LIBRARY_NAME", "nvidia".to_string())));
    }

    #[test]
    fn the_amd_card_with_more_memory_is_named() {
        let env = high_performance_env(&[
            device("amdgpu", "0000:03:00.0", 8 << 30),
            device("amdgpu", "0000:0c:00.0", 512 << 20),
        ]);
        assert_eq!(env, [("DRI_PRIME", "pci-0000_03_00_0".to_string())]);
    }

    #[test]
    fn unknown_cards_are_left_to_the_system() {
        assert!(high_performance_env(&[device("i915", "0000:00:02.0", 0), device("xe", "0000:03:00.0", 0)]).is_empty());
    }
}
