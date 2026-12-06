use serde::Deserialize;
use serde_json::Value;

use super::windows_policy::{WindowsDiskFacts, classify_windows_disk};
use super::{FlashDrive, FlashDriveMountpoint, is_flash_target_size};

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct PsDisk {
  number: u32,
  friendly_name: Option<String>,
  size: Option<u64>,
  is_boot: Option<bool>,
  is_system: Option<bool>,
  is_read_only: Option<bool>,
  bus_type: Option<String>,
  removable_media: Option<bool>,
}

impl PsDisk {
  fn name(&self) -> &str {
    self.friendly_name.as_deref().unwrap_or("unnamed")
  }

  fn facts(&self) -> WindowsDiskFacts<'_> {
    WindowsDiskFacts {
      bus_type: self.bus_type.as_deref().unwrap_or("unknown"),
      removable_media: self.removable_media.unwrap_or(false),
      // A disk whose boot or system flag Windows did not report is never erased.
      is_boot: self.is_boot.unwrap_or(true),
      is_system: self.is_system.unwrap_or(true),
    }
  }
}

fn run_powershell(script: &str) -> Result<String, String> {
  let output = crate::firmware::hidden_command("powershell")
    .args(["-NoProfile", "-NonInteractive", "-Command", script])
    .output()
    .map_err(|e| format!("Failed to run powershell: {e}"))?;
  if !output.status.success() {
    return Err(format!("powershell failed: {}", String::from_utf8_lossy(&output.stderr)));
  }
  Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

fn list_disks() -> Result<Vec<PsDisk>, String> {
  // Get-Disk has no removable flag; Win32_DiskDrive does, keyed by the same
  // disk number. Built-in card readers need it because they report a SCSI bus.
  let stdout = run_powershell(
    "$removable = @{}; Get-CimInstance -ClassName Win32_DiskDrive -ErrorAction SilentlyContinue | ForEach-Object { $removable[[int]$_.Index] = ($_.MediaType -eq 'Removable Media') -or (@($_.Capabilities) -contains 7) }; Get-Disk | Select-Object Number,FriendlyName,Size,IsBoot,IsSystem,IsReadOnly,BusType,@{Name='RemovableMedia';Expression={[bool]$removable[[int]$_.Number]}} | ConvertTo-Json -Depth 4",
  )?;
  if stdout.is_empty() {
    return Ok(Vec::new());
  }
  let value: Value =
    serde_json::from_str(&stdout).map_err(|e| format!("Failed to parse Get-Disk JSON: {e}"))?;
  let array = if value.is_array() {
    value
  } else {
    Value::Array(vec![value])
  };
  serde_json::from_value(array).map_err(|e| format!("Failed to map Get-Disk JSON: {e}"))
}

fn list_partition_mountpoints(disk_number: u32) -> Vec<FlashDriveMountpoint> {
  let script = format!(
    "Get-Partition -DiskNumber {disk_number} | Where-Object {{ $_.DriveLetter }} | ForEach-Object {{ $v = Get-Volume -DriveLetter $_.DriveLetter -ErrorAction SilentlyContinue; [pscustomobject]@{{ DriveLetter = [string]$_.DriveLetter; Label = if ($v) {{ $v.FileSystemLabel }} else {{ $null }} }} }} | ConvertTo-Json -Depth 3"
  );
  let Ok(stdout) = run_powershell(&script) else {
    return Vec::new();
  };
  if stdout.is_empty() {
    return Vec::new();
  }
  let Ok(value): Result<Value, _> = serde_json::from_str(&stdout) else {
    return Vec::new();
  };
  let array = if value.is_array() {
    value
  } else {
    Value::Array(vec![value])
  };
  let mut mountpoints = Vec::new();
  if let Value::Array(items) = array {
    for item in items {
      let letter = item.get("DriveLetter").and_then(|v| v.as_str()).unwrap_or("");
      if letter.is_empty() {
        continue;
      }
      let label = item
        .get("Label")
        .and_then(|v| v.as_str())
        .map(std::string::ToString::to_string)
        .filter(|s| !s.is_empty());
      mountpoints.push(FlashDriveMountpoint {
        path: format!("{letter}:\\"),
        label,
      });
    }
  }
  mountpoints
}

pub fn list_drives() -> Result<Vec<FlashDrive>, String> {
  let disks = list_disks()?;
  let mut drives = Vec::new();
  for disk in disks {
    let target = match classify_windows_disk(&disk.facts()) {
      Ok(target) => target,
      Err(reason) => {
        crate::log_info!(
          "Not offering PhysicalDrive{} ({}) for flashing: {reason}",
          disk.number,
          disk.name(),
        );
        continue;
      },
    };
    let device = format!("\\\\.\\PhysicalDrive{}", disk.number);
    let mountpoints = list_partition_mountpoints(disk.number);
    drives.push(FlashDrive {
      device: device.clone(),
      raw_device: device,
      description: disk.friendly_name.unwrap_or_else(|| format!("PhysicalDrive{}", disk.number)),
      size: disk.size.unwrap_or(0),
      block_size: 0,
      is_read_only: disk.is_read_only.unwrap_or(false),
      is_removable: true,
      is_usb: target.is_usb,
      is_card: target.is_card,
      is_system: false,
      mountpoints,
    });
  }
  Ok(drives)
}

/// Applies the listing rule to Windows' current view of one disk and returns
/// its size, so a later check can tell whether the disk number moved.
///
/// # Errors
/// Returns why the disk is missing or must not be erased.
pub fn ensure_flash_target(disk_number: u32) -> Result<u64, String> {
  let disk = list_disks()?
    .into_iter()
    .find(|disk| disk.number == disk_number)
    .ok_or_else(|| format!("Windows no longer reports PhysicalDrive{disk_number}"))?;
  classify_windows_disk(&disk.facts()).map_err(|reason| {
    format!("Refusing to flash PhysicalDrive{disk_number} ({}): {reason}", disk.name())
  })?;
  let size = disk.size.unwrap_or(0);
  if !is_flash_target_size(size) {
    return Err(format!(
      "Refusing to flash PhysicalDrive{disk_number} ({}): {size} bytes is not the size of an SD card or USB stick",
      disk.name()
    ));
  }
  Ok(size)
}
