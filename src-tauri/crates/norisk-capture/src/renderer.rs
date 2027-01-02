pub fn draws_with_vulkan(modules: &[String]) -> bool {
    let loaded = |name: &str| modules.iter().any(|module| module.eq_ignore_ascii_case(name));

    loaded("vulkan-1.dll") && (loaded("d3d12.dll") || !loaded("opengl32.dll"))
}
