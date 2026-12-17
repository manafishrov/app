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

/// Re-checks the selected Windows disk right before it is erased, with the
/// same rule that decided whether it was offered, and returns its size.
///
/// # Errors
/// Returns why Windows' current view of the disk makes it unsafe to erase.
#[cfg(target_os = "windows")]
pub fn ensure_windows_flash_target(disk_number: u32) -> Result<u64, String> {
  windows::ensure_flash_target(disk_number)
}

/// Checks that `device` is among the offered drives and still has the size
/// the user selected, so a card swapped while the image downloaded is caught.
///
/// # Errors
/// Returns why the device no longer matches the selection.
fn check_selected_target(
  drives: &[FlashDrive],
  device: &str,
  expected_size: Option<u64>,
) -> Result<(), String> {
  let drive = drives
    .iter()
    .find(|drive| drive.device == device)
    .ok_or_else(|| format!("{device} is no longer an SD card or USB stick that can be flashed"))?;
  if drive.is_read_only {
    return Err("The selected card is write-protected. Unlock it and retry.".into());
  }
  match expected_size {
    Some(expected) if drive.size != expected => Err(format!(
      "{device} now holds a {} byte disk, not the selected {expected} byte one",
      drive.size
    )),
    _ => Ok(()),
  }
}

/// Re-checks the selected device right before it is erased.
///
/// # Errors
/// Returns why the device is no longer the flash target the user selected.
pub fn ensure_selected_flash_target(
  device: &str,
  expected_size: Option<u64>,
) -> Result<(), String> {
  check_selected_target(&list_drives()?, device, expected_size)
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
          && (drive.is_removable || drive.is_card);
        if !offered {
          crate::log_info!(
            "Not offering {} ({}, {} bytes) for flashing: it is a system disk, not removable media, or outside {MIN_DRIVE_SIZE_BYTES}..={MAX_DRIVE_SIZE_BYTES} bytes",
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

  fn drive(device: &str, size: u64) -> FlashDrive {
    FlashDrive {
      device: device.to_string(),
      raw_device: device.to_string(),
      description: "SD card".to_string(),
      size,
      block_size: 512,
      is_read_only: false,
      is_removable: true,
      is_usb: false,
      is_card: true,
      is_system: false,
      mountpoints: Vec::new(),
    }
  }

  #[test]
  fn accepts_the_selected_card_while_it_is_still_offered() {
    let drives = [drive("/dev/sdb", 32_000_000_000)];
    assert!(check_selected_target(&drives, "/dev/sdb", Some(32_000_000_000)).is_ok());
  }

  #[test]
  fn refuses_a_device_that_is_no_longer_offered_or_changed_size() {
    let drives = [drive("/dev/sdb", 64_000_000_000)];
    assert!(check_selected_target(&drives, "/dev/sdc", Some(64_000_000_000)).is_err());
    assert!(check_selected_target(&drives, "/dev/sdb", Some(32_000_000_000)).is_err());
  }

  #[test]
  fn rejects_write_protected_cards_before_opening_them() {
    let mut card = drive("/dev/sdb", 32_000_000_000);
    card.is_read_only = true;
    assert!(check_selected_target(&[card], "/dev/sdb", Some(32_000_000_000)).is_err());
  }

  #[test]
  fn flash_targets_are_sd_card_or_usb_stick_sized() {
    assert!(!is_flash_target_size(4_000_000_000));
    assert!(is_flash_target_size(MIN_DRIVE_SIZE_BYTES));
    assert!(is_flash_target_size(2_000_000_000_000));
    assert!(!is_flash_target_size(4_000_000_000_000));
  }
}
