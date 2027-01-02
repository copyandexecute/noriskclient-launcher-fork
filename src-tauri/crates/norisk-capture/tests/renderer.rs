use norisk_capture::renderer::draws_with_vulkan;

fn vulkan(modules: &[&str]) -> bool {
    draws_with_vulkan(&modules.iter().map(|m| m.to_string()).collect::<Vec<_>>())
}

#[test]
fn an_opengl_game_keeps_the_hook() {
    assert!(!vulkan(&["javaw.exe", "opengl32.dll", "nvoglv64.dll"]));
    assert!(!vulkan(&["javaw.exe", "opengl32.dll", "d3d11.dll", "dxgi.dll", "d3d12.dll"]));
}

#[test]
fn a_game_that_fell_back_to_opengl_keeps_the_hook() {
    assert!(!vulkan(&["javaw.exe", "vulkan-1.dll", "opengl32.dll", "nvoglv64.dll"]));
}

#[test]
fn a_direct3d_game_keeps_the_hook() {
    assert!(!vulkan(&["game.exe", "d3d11.dll", "dxgi.dll"]));
    assert!(!vulkan(&["game.exe", "d3d12.dll", "dxgi.dll"]));
}

#[test]
fn minecraft_on_vulkan_is_recognised_even_with_opengl_loaded() {
    assert!(vulkan(&["javaw.exe", "vulkan-1.dll", "dxgi.dll", "d3d12.dll", "opengl32.dll"]));
}

#[test]
fn a_game_without_opengl_is_recognised_by_the_vulkan_loader() {
    assert!(vulkan(&["game.exe", "vulkan-1.dll"]));
}

#[test]
fn module_names_match_in_any_case() {
    assert!(vulkan(&["javaw.exe", "VULKAN-1.DLL", "D3D12.dll", "OPENGL32.dll"]));
    assert!(!vulkan(&["javaw.exe", "Vulkan-1.dll", "OPENGL32.DLL"]));
}

#[test]
fn nothing_loaded_is_not_vulkan() {
    assert!(!vulkan(&[]));
}
