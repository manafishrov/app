//! Which Windows disks may be offered and erased as flash targets.
//!
//! Plain data in, decision out, so the rule is tested on every platform even
//! though only Windows builds use it.

/// What Windows reports about a disk, from `Get-Disk` and `Win32_DiskDrive`.
pub struct WindowsDiskFacts<'a> {
  pub bus_type: &'a str,
  /// `Win32_DiskDrive` reports removable media (built-in card readers).
  pub removable_media: bool,
  pub is_boot: bool,
  pub is_system: bool,
}

#[derive(Debug, PartialEq, Eq)]
pub struct WindowsFlashTarget {
  pub is_usb: bool,
  pub is_card: bool,
}

/// Returns the target kind, or the reason the disk must never be flashed.
///
/// # Errors
/// Returns the refusal reason for boot, system and fixed disks.
pub fn classify_windows_disk(facts: &WindowsDiskFacts<'_>) -> Result<WindowsFlashTarget, String> {
  if facts.is_boot || facts.is_system {
    return Err("Windows marks it as a boot or system disk".to_string());
  }
  let bus = facts.bus_type.to_ascii_lowercase();
  let is_usb = bus == "usb";
  let is_card = bus == "sd" || bus == "mmc";
  // The bus alone proves nothing: a USB SSD is fixed media on a USB bus, and a
  // built-in Realtek card reader puts its card on a SCSI bus. Only an SD/MMC
  // bus or Windows' removable-media flag marks an SD card or stick.
  if is_card || facts.removable_media {
    return Ok(WindowsFlashTarget { is_usb, is_card });
  }
  Err(format!(
    "Windows does not report removable media on bus type {:?}",
    facts.bus_type
  ))
}

#[cfg(test)]
mod tests {
  // Assertions are the purpose of these tests.
  #![allow(clippy::missing_panics_doc)]
  use super::*;

  const fn facts(bus_type: &str, removable_media: bool) -> WindowsDiskFacts<'_> {
    WindowsDiskFacts {
      bus_type,
      removable_media,
      is_boot: false,
      is_system: false,
    }
  }

  #[test]
  fn offers_a_card_in_a_built_in_scsi_card_reader() {
    assert_eq!(
      classify_windows_disk(&facts("SCSI", true)),
      Ok(WindowsFlashTarget {
        is_usb: false,
        is_card: false
      })
    );
  }

  #[test]
  fn refuses_a_fixed_scsi_or_nvme_disk() {
    assert!(classify_windows_disk(&facts("SCSI", false)).is_err());
    assert!(classify_windows_disk(&facts("NVMe", false)).is_err());
  }

  #[test]
  fn offers_a_usb_stick_or_card_reader_with_removable_media() {
    assert_eq!(
      classify_windows_disk(&facts("USB", true)),
      Ok(WindowsFlashTarget {
        is_usb: true,
        is_card: false
      })
    );
  }

  #[test]
  fn refuses_a_usb_ssd_with_fixed_media() {
    assert!(classify_windows_disk(&facts("USB", false)).is_err());
  }

  #[test]
  fn offers_an_sd_bus_without_the_media_flag() {
    assert_eq!(
      classify_windows_disk(&facts("SD", false)),
      Ok(WindowsFlashTarget {
        is_usb: false,
        is_card: true
      })
    );
  }

  #[test]
  fn refuses_boot_and_system_disks_even_when_removable() {
    let mut boot = facts("USB", true);
    boot.is_boot = true;
    assert!(classify_windows_disk(&boot).is_err());
    let mut system = facts("SCSI", true);
    system.is_system = true;
    assert!(classify_windows_disk(&system).is_err());
  }
}
