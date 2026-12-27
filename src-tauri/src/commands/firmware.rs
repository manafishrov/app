use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::Deserialize;
use tauri::async_runtime::spawn_blocking;
use tauri::{AppHandle, Emitter, State, command};

use serde::Serialize;

use crate::firmware::{
  FirmwareDownloadRequest, FirmwareManifestRequest, FirmwareRelease, FirmwareReleaseManifest,
  FirmwareReleasesRequest, FlashDrive, FlashStatus, cleanup_cache, download_firmware,
  fetch_manifest, fetch_releases, list_drives, parse_status_line,
};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct FlashProgressEvent {
  phase: String,
  bytes_written: u64,
  total_bytes: u64,
  bytes_per_second: u64,
  message: Option<String>,
}

use crate::constants::FLASH_PROGRESS_EVENT;

#[derive(Default)]
pub struct FlashControl {
  active: Mutex<Option<(std::path::PathBuf, tokio_util::sync::CancellationToken)>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlashImageRequest {
  device: String,
  size: u64,
  artifact: FirmwareDownloadRequest,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupFirmwareCacheRequest {
  pub keep_file_name: Option<String>,
}

#[command]
/// # Errors
/// Returns an error if the `GitHub` releases cannot be fetched or parsed.
pub async fn list_firmware_releases(
  payload: FirmwareReleasesRequest,
) -> Result<Vec<FirmwareRelease>, String> {
  tokio::time::timeout(
    Duration::from_secs(60),
    fetch_releases(&payload.repo_url, payload.legacy_tag.as_deref()),
  )
  .await
  .map_err(|_| "Timed out loading firmware releases. Check your connection and retry.")?
}

#[command]
/// # Errors
/// Returns an error if the manifest cannot be fetched, verified, or parsed.
pub async fn fetch_firmware_manifest(
  payload: FirmwareManifestRequest,
) -> Result<FirmwareReleaseManifest, String> {
  tokio::time::timeout(Duration::from_secs(60), fetch_manifest(&payload.manifest_url))
    .await
    .map_err(|_| "Timed out loading the firmware manifest. Check your connection and retry.")?
}

#[command]
/// # Errors
/// Returns an error if the firmware cache directory cannot be cleaned.
pub fn cleanup_firmware_cache(payload: CleanupFirmwareCacheRequest) -> Result<(), String> {
  cleanup_cache(payload.keep_file_name)
}

#[command]
/// # Errors
/// Returns an error if drive enumeration fails or is not implemented for the platform.
pub fn list_flash_drives() -> Result<Vec<FlashDrive>, String> {
  list_drives()
}

impl From<&FlashStatus> for FlashProgressEvent {
  fn from(status: &FlashStatus) -> Self {
    match status {
      FlashStatus::Starting => Self {
        phase: "starting".to_string(),
        bytes_written: 0,
        total_bytes: 0,
        bytes_per_second: 0,
        message: None,
      },
      FlashStatus::Decompressing {
        bytes_processed,
        total_bytes,
      } => Self {
        phase: "decompressing".to_string(),
        bytes_written: *bytes_processed,
        total_bytes: *total_bytes,
        bytes_per_second: 0,
        message: None,
      },
      FlashStatus::Flashing {
        bytes_written,
        total_bytes,
        bytes_per_second,
      } => Self {
        phase: "flashing".to_string(),
        bytes_written: *bytes_written,
        total_bytes: *total_bytes,
        bytes_per_second: *bytes_per_second,
        message: None,
      },
      FlashStatus::Verifying {
        bytes_verified,
        total_bytes,
      } => Self {
        phase: "verifying".to_string(),
        bytes_written: *bytes_verified,
        total_bytes: *total_bytes,
        bytes_per_second: 0,
        message: None,
      },
      FlashStatus::Completed => Self {
        phase: "completed".to_string(),
        bytes_written: 0,
        total_bytes: 0,
        bytes_per_second: 0,
        message: None,
      },
      FlashStatus::Error { message } => Self {
        phase: "error".to_string(),
        bytes_written: 0,
        total_bytes: 0,
        bytes_per_second: 0,
        message: Some(message.clone()),
      },
    }
  }
}

/// # Errors
///
/// Returns an error if the current application binary path cannot be resolved.
fn current_binary_path() -> Result<std::path::PathBuf, String> {
  std::env::current_exe().map_err(|e| format!("Could not resolve current binary: {e}"))
}

/// Fail with an actionable error if the elevation launcher is missing, rather
/// than hanging. A packaged GUI app has no terminal, so `pkexec` is required.
///
/// # Errors
///
/// Returns an error describing the missing launcher and how to install it.
#[cfg(target_os = "linux")]
fn ensure_elevation_available() -> Result<(), String> {
  if which_in_path("pkexec").is_some() {
    return Ok(());
  }
  Err(
    "Cannot elevate privileges to flash: `pkexec` was not found. Flashing requires polkit \
     (PolicyKit) with a running authentication agent. Install the `polkit` package and ensure \
     a polkit authentication agent is running for your desktop session, then try again."
      .to_string(),
  )
}

#[cfg(target_os = "linux")]
fn which_in_path(program: &str) -> Option<std::path::PathBuf> {
  let path_var = std::env::var_os("PATH")?;
  for dir in std::env::split_paths(&path_var) {
    let candidate = dir.join(program);
    if candidate.is_file() {
      return Some(candidate);
    }
  }
  None
}

/// Spawn the flasher subprocess with elevated privileges (Linux).
///
/// Uses `pkexec` so the user gets a graphical polkit authentication dialog.
/// polkit resets the environment for the elevated process, so the dynamic
/// library search paths the binary relies on are forwarded explicitly by
/// invoking the binary through `env VAR=value ...`.
///
/// # Errors
///
/// Returns an error if the elevated process cannot be spawned or waited on.
#[cfg(target_os = "linux")]
fn spawn_elevated_flasher(
  binary: &std::path::Path,
  flasher_args: &[String],
) -> Result<std::process::ExitStatus, std::io::Error> {
  // Library paths the elevated process needs (injected via the env).
  const FORWARDED_ENV_VARS: [&str; 2] = ["LD_LIBRARY_PATH", "GST_PLUGIN_SYSTEM_PATH_1_0"];

  let mut command = std::process::Command::new("pkexec");
  // `env` forwards them despite pkexec sanitising the inherited environment.
  command.arg("env");
  for var in FORWARDED_ENV_VARS {
    if let Ok(value) = std::env::var(var)
      && !value.is_empty()
    {
      command.arg(format!("{var}={value}"));
    }
  }
  command.arg(binary).args(flasher_args).status()
}

/// Spawn the elevated flasher via the `runas` native elevation dialog.
///
/// # Errors
///
/// Returns an error if the elevated process cannot be spawned or waited on.
#[cfg(not(target_os = "linux"))]
fn spawn_elevated_flasher(
  binary: &std::path::Path,
  flasher_args: &[String],
) -> Result<std::process::ExitStatus, std::io::Error> {
  runas::Command::new(binary).args(flasher_args).gui(true).show(false).status()
}

fn last_status(path: &std::path::Path) -> Option<FlashStatus> {
  std::fs::read_to_string(path).ok()?.lines().rev().find_map(parse_status_line)
}

/// # Errors
/// Rejects a failed subprocess or a missing verification result.
fn flash_result(success: bool, status: Option<FlashStatus>) -> Result<(), String> {
  match status {
    Some(FlashStatus::Completed) if success => Ok(()),
    Some(FlashStatus::Error { message }) => Err(message),
    _ => Err(
      "The SD card writer exited without confirming verification. Check permissions and retry."
        .into(),
    ),
  }
}

/// # Errors
/// Returns a launch, write or verification failure after the helper exits.
fn run_writer(app: &AppHandle, args: &[String], path: &std::path::Path) -> Result<(), String> {
  let binary = current_binary_path()?;
  std::thread::scope(|scope| {
    let child = scope.spawn(|| spawn_elevated_flasher(&binary, args));
    let mut length = 0;
    while !child.is_finished() {
      std::thread::sleep(Duration::from_millis(200));
      let size = std::fs::metadata(path).map_or(0, |meta| meta.len());
      if size != length
        && let Some(status) = last_status(path)
      {
        length = size;
        if !matches!(status, FlashStatus::Error { .. } | FlashStatus::Completed) {
          let _ = app.emit(FLASH_PROGRESS_EVENT, &FlashProgressEvent::from(&status));
        }
      }
    }
    let exit = child
      .join()
      .map_err(|_| "SD card writer stopped unexpectedly")?
      .map_err(|e| format!("Could not launch the SD card writer: {e}"))?;
    flash_result(exit.success(), last_status(path))
  })
}

/// # Errors
/// Propagates cancellation, download and writer errors.
async fn download_and_write(
  app: AppHandle,
  payload: FlashImageRequest,
  session: tempfile::TempDir,
  cancel: tokio_util::sync::CancellationToken,
) -> Result<(), String> {
  let image_size = payload.artifact.size;
  let image = tokio::select! {
    () = cancel.cancelled() => return Err("Flash cancelled".into()),
    result = download_firmware(&app,payload.artifact) => result?,
  };
  spawn_blocking(move || {
    let path = session.path().join("status.jsonl");
    let args = [
      "--flash".into(),
      format!("--device={}", payload.device),
      format!("--expect-size={}", payload.size),
      format!("--status-file={}", path.display()),
      format!("--image={}", image.display()),
      format!("--image-size={image_size}"),
    ];
    if cancel.is_cancelled() {
      return Err("Flash cancelled".into());
    }
    run_writer(&app, &args, &path)
  })
  .await
  .map_err(|e| e.to_string())?
}

#[command]
/// # Errors
/// Returns an error on cancellation, concurrent use or any unverified result.
pub async fn flash_image(
  app: AppHandle,
  state: State<'_, Arc<FlashControl>>,
  payload: FlashImageRequest,
) -> Result<(), String> {
  #[cfg(target_os = "linux")]
  ensure_elevation_available()?;
  let session = tempfile::Builder::new()
    .prefix("manafish-flasher-")
    .tempdir()
    .map_err(|e| e.to_string())?;
  let cancel = tokio_util::sync::CancellationToken::new();
  {
    let mut active = state.active.lock().map_err(|e| e.to_string())?;
    if active.is_some() {
      return Err("An SD card update is already running.".into());
    }
    *active = Some((session.path().join("cancel.flag"), cancel.clone()));
  }
  let result = download_and_write(app, payload, session, cancel).await;
  *state.active.lock().map_err(|e| e.to_string())? = None;
  result
}

#[command]
/// # Errors
/// Returns an error if the cancellation signal cannot be written.
#[allow(clippy::needless_pass_by_value)]
pub fn cancel_flash(state: State<'_, Arc<FlashControl>>) -> Result<(), String> {
  let active = state.active.lock().map_err(|e| e.to_string())?;
  if let Some((path, cancel)) = active.as_ref() {
    cancel.cancel();
    std::fs::write(path, b"cancel").map_err(|e| e.to_string())?;
  }
  Ok(())
}

#[cfg(test)]
mod tests {
  use super::*;

  /// # Panics
  /// Panics if an unverified write succeeds.
  #[test]
  fn only_a_verified_clean_exit_completes_the_update() {
    assert!(flash_result(true, Some(FlashStatus::Completed)).is_ok());
    assert!(flash_result(false, Some(FlashStatus::Completed)).is_err());
    assert!(flash_result(false, None).is_err());
    assert!(flash_result(true, Some(FlashStatus::Starting)).is_err());
    assert!(flash_result(true, None).is_err());
    assert_eq!(
      flash_result(
        false,
        Some(FlashStatus::Error {
          message: "read failed".into()
        })
      ),
      Err("read failed".into())
    );
  }
}
