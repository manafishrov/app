use serde::{Deserialize, Serialize};

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "windows")]
mod windows;
#[cfg(any(target_os = "windows", test))]
mod windows_policy;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlashDriveMountpoint {
  pub path: String,
  pub label: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[allow(clippy::struct_excessive_bools)] // Serialized shape is frontend-facing and must stay stable.
pub struct FlashDrive {
  pub device: String,
  pub raw_device: String,
  pub description: String,
  pub size: u64,
  pub block_size: u32,
  pub is_read_only: bool,
  pub is_removable: bool,
  pub is_usb: bool,
  pub is_card: bool,
  pub is_system: bool,
  pub mountpoints: Vec<FlashDriveMountpoint>,
}

use crate::constants::{MAX_DRIVE_SIZE_BYTES, MIN_DRIVE_SIZE_BYTES};

/// Whether a disk is the size of an SD card or USB stick, not a hard disk.
#[must_use]
pub const fn is_flash_target_size(size: u64) -> bool {
  size >= MIN_DRIVE_SIZE_BYTES && size <= MAX_DRIVE_SIZE_BYTES
}

/// Re-checks the selected disk right before it is erased, with the same rule
/// that decided whether it was offered.
///
/// # Errors
/// Returns why Windows' current view of the disk makes it unsafe to erase.
#[cfg(target_os = "windows")]
pub fn ensure_windows_flash_target(disk_number: u32) -> Result<(), String> {
  windows::ensure_flash_target(disk_number)
}

/// # Errors
/// Returns an error if drive enumeration fails or is not implemented for the platform.
pub fn list_drives() -> Result<Vec<FlashDrive>, String> {
  #[cfg(target_os = "macos")]
  let drives = macos::list_drives()?;
  #[cfg(target_os = "linux")]
  let drives = linux::list_drives()?;
  #[cfg(target_os = "windows")]
  let drives = windows::list_drives()?;
  #[cfg(not(any(target_os = "macos", target_os = "linux", target_os = "windows")))]
  return Err("Drive enumeration is not implemented on this platform".to_string());

  // Only surface removable flash targets (SD cards, USB sticks). Internal
  // system disks and pseudo devices must never appear as flash destinations.
  Ok(
    drives
      .into_iter()
      .filter(|drive| {
        let offered = is_flash_target_size(drive.size)
          && !drive.is_system
          && (drive.is_removable || drive.is_usb || drive.is_card);
        if !offered {
          crate::log_info!(
            "Not offering {} ({}, {} bytes) for flashing: it is a system disk, not removable, or outside {MIN_DRIVE_SIZE_BYTES}..={MAX_DRIVE_SIZE_BYTES} bytes",
            drive.device,
            drive.description,
            drive.size,
          );
        }
        offered
      })
      .collect(),
  )
}

#[cfg(test)]
mod tests {
  // Assertions are the purpose of these tests.
  #![allow(clippy::missing_panics_doc)]
  use super::*;

  #[test]
  fn flash_targets_are_sd_card_or_usb_stick_sized() {
    assert!(!is_flash_target_size(4_000_000_000));
    assert!(is_flash_target_size(MIN_DRIVE_SIZE_BYTES));
    assert!(is_flash_target_size(2_000_000_000_000));
    assert!(!is_flash_target_size(4_000_000_000_000));
  }
}
