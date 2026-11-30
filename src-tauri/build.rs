use std::process::Command;

fn command_stdout(args: &[&str]) -> Option<String> {
  let output = Command::new("git").args(args).output().ok()?;
  if !output.status.success() {
    return None;
  }
  let value = String::from_utf8(output.stdout).ok()?;
  let value = value.trim();
  (!value.is_empty()).then(|| value.to_string())
}

fn watch_git_head() {
  let Some(head_path) = command_stdout(&["rev-parse", "--git-path", "HEAD"]) else {
    return;
  };
  println!("cargo:rerun-if-changed={head_path}");

  let Some(head_ref) = command_stdout(&["symbolic-ref", "HEAD"]) else {
    return;
  };
  if let Some(ref_path) = command_stdout(&["rev-parse", "--git-path", &head_ref]) {
    println!("cargo:rerun-if-changed={ref_path}");
  }
}

fn expose_development_version() {
  if std::env::var("PROFILE").as_deref() != Ok("debug") {
    return;
  }

  let Some(description) = command_stdout(&[
    "describe", "--tags", "--match", "v[0-9]*", "--long", "--dirty",
  ]) else {
    return;
  };
  println!("cargo:rustc-env=MANAFISH_GIT_DESCRIBE={description}");
}

fn main() -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
  watch_git_head();
  expose_development_version();

  // `cfg!` in a build script describes the host, so read the target from Cargo.
  let target_os = std::env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();

  if target_os == "macos" {
    println!("cargo:rustc-link-arg=-Wl,-rpath,@loader_path/../Frameworks");
  }

  // Tauri installs the binary at /usr/bin/manafish and bundled resources
  // (FFmpeg etc.) at /usr/lib/Manafish/ (deb/rpm use product_name verbatim for
  // the resource dir). From the binary that is $ORIGIN/../lib/Manafish.
  // The WebRTC-enabled WebKitGTK runtime ships under webkit/lib in the same
  // resource dir; it must win over the host webkit, so it is on the rpath too.
  if target_os == "linux" {
    println!(
      "cargo:rustc-link-arg=-Wl,-rpath,$ORIGIN/../lib/Manafish/webkit/lib:$ORIGIN/../lib/Manafish"
    );
  }

  // rfd's dialogs import TaskDialogIndirect, which only Common Controls v6
  // exports. tauri-build embeds the manifest that selects v6 into the app binary
  // alone, so test binaries loaded the v5 comctl32.dll and failed to start with
  // STATUS_ENTRYPOINT_NOT_FOUND. Embed the same manifest in every MSVC target.
  let mut attributes = tauri_build::Attributes::new();
  if target_os == "windows" && std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") {
    let manifest =
      std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("windows-app-manifest.xml");
    println!("cargo:rerun-if-changed={}", manifest.display());
    println!("cargo:rustc-link-arg=/MANIFEST:EMBED");
    println!("cargo:rustc-link-arg=/MANIFESTINPUT:{}", manifest.display());
    attributes =
      attributes.windows_attributes(tauri_build::WindowsAttributes::new_without_app_manifest());
  }
  tauri_build::try_build(attributes)?;
  Ok(())
}
