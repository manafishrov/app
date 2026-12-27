use sha2::{Digest, Sha256};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::Path;
#[cfg(target_os = "windows")]
use std::time::Duration;
use std::time::Instant;

use serde::Deserialize;

use super::decompress::stream_image;
use super::status::{FlashStatus, StatusWriter};

use crate::constants::PROGRESS_THROTTLE_MS;

#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FlashArgs {
  pub image: String,
  pub device: String,
  pub status_file: String,
  pub image_size: u64,
  /// Size of the disk the user selected; the device must still have it.
  pub expected_size: Option<u64>,
}

pub struct DeviceHandle {
  pub file: std::fs::File,
  #[cfg(target_os = "windows")]
  pub _volume_handles: Vec<windows::Win32::Foundation::HANDLE>,
}

impl Drop for DeviceHandle {
  fn drop(&mut self) {
    #[cfg(target_os = "windows")]
    {
      use windows::Win32::Foundation::CloseHandle;
      for handle in std::mem::take(&mut self._volume_handles) {
        unsafe {
          let _ = CloseHandle(handle);
        }
      }
    }
  }
}

#[cfg(target_os = "macos")]
/// # Errors
///
/// Returns an error if the disk cannot be unmounted or its raw device cannot
/// be opened for read/write access.
fn open_device(device: &str) -> Result<DeviceHandle, String> {
  use std::fs::OpenOptions;
  use std::process::Command;

  let unmount = Command::new("/usr/sbin/diskutil")
    .args(["unmountDisk", "force", device])
    .output()
    .map_err(|e| format!("diskutil unmountDisk failed to spawn: {e}"))?;
  if !unmount.status.success() {
    return Err(format!(
      "diskutil unmountDisk failed: {}",
      String::from_utf8_lossy(&unmount.stderr)
    ));
  }

  let raw_path = device.replace("/dev/disk", "/dev/rdisk");
  let file = OpenOptions::new()
    .read(true)
    .write(true)
    .open(&raw_path)
    .map_err(|e| format!("Failed to open raw device {raw_path}: {e}"))?;
  Ok(DeviceHandle { file })
}

/// Whether `source` is the whole disk `device` or one of its partitions.
///
/// Partitions append a number (`/dev/sda1`), or `p` and a number when the disk
/// name already ends in a digit (`/dev/mmcblk0p1`). A bare prefix match would
/// also catch other disks such as `/dev/sdaa1` and unmount them.
#[cfg(any(target_os = "linux", test))]
fn is_device_or_partition(source: &str, device: &str) -> bool {
  let Some(suffix) = source.strip_prefix(device) else {
    return false;
  };
  if suffix.is_empty() {
    return true;
  }
  let number = if device.ends_with(|c: char| c.is_ascii_digit()) {
    suffix.strip_prefix('p').unwrap_or("")
  } else {
    suffix
  };
  !number.is_empty() && number.bytes().all(|b| b.is_ascii_digit())
}

#[cfg(target_os = "linux")]
/// # Errors
///
/// Returns an error if matching mounts cannot be read or unmounted, or the
/// block device cannot be opened exclusively for read/write access.
fn open_device(device: &str) -> Result<DeviceHandle, String> {
  use std::ffi::CString;
  use std::fs::{OpenOptions, read_to_string};
  use std::os::unix::fs::OpenOptionsExt;

  let mounts = read_to_string("/proc/mounts").map_err(|e| e.to_string())?;
  let mut targets: Vec<String> = Vec::new();
  for line in mounts.lines() {
    let mut parts = line.split_whitespace();
    if let (Some(source), Some(target)) = (parts.next(), parts.next())
      && is_device_or_partition(source, device)
    {
      targets.push(target.to_string());
    }
  }

  for target in &targets {
    let target_c = CString::new(target.as_str()).map_err(|e| e.to_string())?;
    let attempts = [
      libc::MNT_EXPIRE,
      libc::MNT_EXPIRE,
      libc::MNT_DETACH,
      libc::MNT_FORCE,
    ];
    let mut last_errno = 0;
    let mut ok = false;
    for flag in attempts {
      let rc = unsafe { libc::umount2(target_c.as_ptr(), flag) };
      if rc == 0 {
        ok = true;
        break;
      }
      last_errno = unsafe { *libc::__errno_location() };
    }
    if !ok {
      return Err(format!("Failed to unmount {target} (errno {last_errno})"));
    }
  }

  // O_EXCL for exclusive access. No O_DIRECT: it requires block-aligned
  // writes, but decompressed chunks are arbitrary sizes (EINVAL otherwise).
  // Durability comes from the final sync_all in flush_device_to_media.
  let file = OpenOptions::new()
    .read(true)
    .write(true)
    .custom_flags(libc::O_EXCL)
    .open(device)
    .map_err(|e| format!("Failed to open block device {device}: {e}"))?;
  Ok(DeviceHandle { file })
}

#[cfg(target_os = "windows")]
const WINDOWS_DISKPART_MIN_INTERVAL: Duration = Duration::from_secs(15);

#[cfg(target_os = "windows")]
static WINDOWS_LAST_DISKPART_RUN: std::sync::OnceLock<std::sync::Mutex<Option<Instant>>> =
  std::sync::OnceLock::new();

#[cfg(target_os = "windows")]
fn remaining_diskpart_interval(last_run: Option<Instant>) -> Option<Duration> {
  last_run.and_then(|finished_at| WINDOWS_DISKPART_MIN_INTERVAL.checked_sub(finished_at.elapsed()))
}

/// Waits until diskpart may run again, so a check made right after this is
/// not followed by a long throttling pause before the next diskpart script.
#[cfg(target_os = "windows")]
fn wait_for_diskpart_slot() -> Result<(), String> {
  let last_run = WINDOWS_LAST_DISKPART_RUN.get_or_init(|| std::sync::Mutex::new(None));
  let remaining = {
    let guard = last_run
      .lock()
      .map_err(|e| format!("Failed to coordinate diskpart access: {e}"))?;
    remaining_diskpart_interval(*guard)
  };
  if let Some(duration) = remaining {
    std::thread::sleep(duration);
  }
  Ok(())
}

#[cfg(target_os = "windows")]
fn run_diskpart_script(context: &str, contents: &str) -> Result<(), String> {
  use std::io::Write as _;

  let mut script =
    tempfile::NamedTempFile::new().map_err(|e| format!("Failed to create diskpart script: {e}"))?;
  script
    .write_all(contents.as_bytes())
    .map_err(|e| format!("Failed to write diskpart script: {e}"))?;
  script.flush().map_err(|e| format!("Failed to flush diskpart script: {e}"))?;

  let last_run = WINDOWS_LAST_DISKPART_RUN.get_or_init(|| std::sync::Mutex::new(None));
  let mut last_run_guard = last_run
    .lock()
    .map_err(|e| format!("Failed to coordinate diskpart access: {e}"))?;
  if let Some(duration) = remaining_diskpart_interval(*last_run_guard) {
    std::thread::sleep(duration);
  }

  let output_result = super::hidden_command("diskpart").arg("/s").arg(script.path()).output();
  *last_run_guard = Some(Instant::now());
  let output = output_result.map_err(|e| format!("Failed to run diskpart: {e}"))?;

  if output.status.success() {
    return Ok(());
  }

  let stdout = String::from_utf8_lossy(&output.stdout);
  let stderr = String::from_utf8_lossy(&output.stderr);
  Err(format!(
    "{context}. Diskpart status: {}. Diskpart script: {contents:?}. Diskpart stdout: {stdout}. Diskpart stderr: {stderr}",
    output.status
  ))
}

#[cfg(target_os = "windows")]
/// # Errors
///
/// Returns an error if the physical drive path is invalid, related volumes
/// cannot be locked and dismounted, or the drive cannot be opened.
fn open_device(device: &str, status: &StatusWriter) -> Result<DeviceHandle, String> {
  use std::os::windows::io::FromRawHandle;

  use windows::Win32::Foundation::{CloseHandle, GENERIC_READ, GENERIC_WRITE, HANDLE};
  use windows::Win32::Storage::FileSystem::{CreateFileW, OPEN_EXISTING};
  use windows::Win32::System::IO::DeviceIoControl;
  use windows::Win32::System::Ioctl::FSCTL_DISMOUNT_VOLUME;
  use windows::core::HSTRING;

  let drive_number = device
    .strip_prefix("\\\\.\\PhysicalDrive")
    .and_then(|n| n.parse::<u32>().ok())
    .ok_or_else(|| format!("Unsupported Windows device path {device}"))?;

  let disk_size = ensure_windows_disk_is_flash_target(drive_number)?;

  let volumes = enumerate_volumes_for_drive(drive_number)?;
  let mut volume_handles: Vec<HANDLE> = Vec::new();
  for letter in volumes {
    let path = HSTRING::from(format!("\\\\.\\{letter}:"));
    let volume_handle = unsafe {
      CreateFileW(
        &path,
        (GENERIC_READ | GENERIC_WRITE).0,
        windows::Win32::Storage::FileSystem::FILE_SHARE_MODE(
          windows::Win32::Storage::FileSystem::FILE_SHARE_READ.0
            | windows::Win32::Storage::FileSystem::FILE_SHARE_WRITE.0,
        ),
        None,
        OPEN_EXISTING,
        windows::Win32::Storage::FileSystem::FILE_FLAGS_AND_ATTRIBUTES(0),
        None,
      )
    }
    .map_err(|e| format!("CreateFile {letter}: failed before forced mount-point removal: {e}"));
    let Ok(volume_handle) = volume_handle else {
      remove_windows_volume_mountpoints(letter)?;
      continue;
    };
    if let Err(message) = lock_volume_with_retries(volume_handle, letter) {
      let _ = unsafe { CloseHandle(volume_handle) };
      remove_windows_volume_mountpoints(letter).map_err(|remove_error| {
        format!("{message}. Forced mount-point removal also failed: {remove_error}")
      })?;
      continue;
    }
    let dismount_ok = unsafe {
      DeviceIoControl(volume_handle, FSCTL_DISMOUNT_VOLUME, None, 0, None, 0, None, None)
    };
    if dismount_ok.is_err() {
      let _ = unsafe { CloseHandle(volume_handle) };
      remove_windows_volume_mountpoints(letter)?;
      continue;
    }
    volume_handles.push(volume_handle);
  }

  close_windows_volume_handles(&mut volume_handles);
  // Dismounting can take a while, and diskpart is throttled after a
  // mount-point removal. Wait first, so the disk number is checked to still
  // name the same removable disk immediately before it is wiped.
  wait_for_diskpart_slot()?;
  if ensure_windows_disk_is_flash_target(drive_number)? != disk_size {
    return Err(format!(
      "PhysicalDrive{drive_number} changed while its volumes were dismounted; nothing was erased"
    ));
  }
  // A cancel request may have arrived during dismount or the DiskPart wait.
  status.check_cancelled()?;
  clean_windows_disk(drive_number)?;
  let drive_handle = open_physical_drive_with_retries(device)?;

  let raw = drive_handle.0;
  let file = unsafe { std::fs::File::from_raw_handle(raw.cast()) };
  Ok(DeviceHandle {
    file,
    _volume_handles: volume_handles,
  })
}

#[cfg(target_os = "windows")]
fn close_windows_volume_handles(handles: &mut Vec<windows::Win32::Foundation::HANDLE>) {
  use windows::Win32::Foundation::CloseHandle;

  for handle in std::mem::take(handles) {
    unsafe {
      let _ = CloseHandle(handle);
    }
  }
}

#[cfg(target_os = "windows")]
fn ensure_windows_disk_is_flash_target(drive_number: u32) -> Result<u64, String> {
  super::drives::ensure_windows_flash_target(drive_number).map_err(|reason| {
    format!("Windows rejected the selected flash target before erasing: {reason}")
  })
}

#[cfg(target_os = "windows")]
fn remove_windows_volume_mountpoints(letter: char) -> Result<(), String> {
  let script = format!("select volume {letter}\nremove all dismount\nexit\n");
  run_diskpart_script(
    &format!("Windows could not remove mount points for {letter}: before flashing"),
    &script,
  )
}

#[cfg(target_os = "windows")]
fn clean_windows_disk(drive_number: u32) -> Result<(), String> {
  let script = format!(
    "rescan\nselect disk {drive_number}\nattributes disk clear readonly noerr\nonline disk noerr\nclean\nexit\n"
  );
  run_diskpart_script("Windows could not clear the selected disk before flashing", &script)
}

#[cfg(target_os = "windows")]
fn open_physical_drive_with_retries(
  device: &str,
) -> Result<windows::Win32::Foundation::HANDLE, String> {
  use windows::Win32::Foundation::{GENERIC_READ, GENERIC_WRITE};
  use windows::Win32::Storage::FileSystem::{
    CreateFileW, FILE_FLAG_WRITE_THROUGH, FILE_SHARE_NONE, OPEN_EXISTING,
  };
  use windows::core::HSTRING;

  const OPEN_RETRY_ATTEMPTS: u32 = 20;
  const OPEN_RETRY_DELAY: Duration = Duration::from_millis(250);

  let path = HSTRING::from(device);
  let mut last_error = String::new();
  for attempt in 1..=OPEN_RETRY_ATTEMPTS {
    let result = unsafe {
      CreateFileW(
        &path,
        (GENERIC_READ | GENERIC_WRITE).0,
        FILE_SHARE_NONE,
        None,
        OPEN_EXISTING,
        FILE_FLAG_WRITE_THROUGH,
        None,
      )
    };
    match result {
      Ok(handle) => return Ok(handle),
      Err(error) => {
        last_error = error.to_string();
        if attempt < OPEN_RETRY_ATTEMPTS {
          std::thread::sleep(OPEN_RETRY_DELAY);
        }
      },
    }
  }

  Err(format!(
    "Windows cleared the selected disk, but {device} could not be opened for exclusive flashing. Unplug and reinsert the drive, then try again. Windows error: {last_error}"
  ))
}

#[cfg(target_os = "windows")]
fn lock_volume_with_retries(
  volume_handle: windows::Win32::Foundation::HANDLE,
  letter: char,
) -> Result<(), String> {
  use windows::Win32::System::IO::DeviceIoControl;
  use windows::Win32::System::Ioctl::FSCTL_LOCK_VOLUME;

  const LOCK_RETRY_ATTEMPTS: u32 = 20;
  const LOCK_RETRY_DELAY: Duration = Duration::from_millis(250);

  let mut last_error = String::new();
  for attempt in 1..=LOCK_RETRY_ATTEMPTS {
    match unsafe { DeviceIoControl(volume_handle, FSCTL_LOCK_VOLUME, None, 0, None, 0, None, None) }
    {
      Ok(()) => return Ok(()),
      Err(error) => {
        last_error = error.to_string();
        if attempt < LOCK_RETRY_ATTEMPTS {
          std::thread::sleep(LOCK_RETRY_DELAY);
        }
      },
    }
  }

  Err(format!(
    "Drive {letter}: is still in use and could not be locked for flashing. Close File Explorer windows, terminals, sync/backup tools, and antivirus scans using that drive, then try again. Windows error: {last_error}"
  ))
}

#[cfg(target_os = "windows")]
fn enumerate_volumes_for_drive(drive_number: u32) -> Result<Vec<char>, String> {
  let script = format!(
    "Get-Partition -DiskNumber {drive_number} | Where-Object {{ $_.DriveLetter }} | ForEach-Object {{ [string]$_.DriveLetter }}"
  );
  let output = super::hidden_command("powershell")
    .args(["-NoProfile", "-NonInteractive", "-Command", &script])
    .output()
    .map_err(|e| format!("powershell failed to spawn: {e}"))?;
  if !output.status.success() {
    return Err(format!("powershell failed: {}", String::from_utf8_lossy(&output.stderr)));
  }
  Ok(
    String::from_utf8_lossy(&output.stdout)
      .lines()
      .filter_map(|line| line.trim().chars().next())
      .filter(char::is_ascii_alphabetic)
      .collect(),
  )
}

struct DeviceSink<'a> {
  device: &'a mut DeviceHandle,
  status: &'a mut StatusWriter,
  bytes_written: u64,
  total_size: u64,
  first_buffer: Option<Vec<u8>>,
  delay_first: bool,
  started_at: Instant,
  last_progress: Instant,
}

impl DeviceSink<'_> {
  /// # Errors
  /// Fails if cancelled, the image changed size, or the device rejects a write.
  fn write_chunk(&mut self, chunk: &[u8]) -> Result<(), String> {
    self.status.check_cancelled()?;
    let end = self.bytes_written + chunk.len() as u64;
    if end > self.total_size {
      return Err("Image grew after validation".into());
    }
    if self.delay_first && self.first_buffer.is_none() {
      self.first_buffer = Some(chunk.to_vec());
      self.device.file.seek(SeekFrom::Start(end)).map_err(|e| e.to_string())?;
    } else {
      self
        .device
        .file
        .write_all(chunk)
        .map_err(|e| format!("Device write failed at {}: {e}", self.bytes_written))?;
    }
    self.bytes_written = end;
    let now = Instant::now();
    if now.duration_since(self.last_progress).as_millis() >= PROGRESS_THROTTLE_MS {
      self.last_progress = now;
      let elapsed = now.duration_since(self.started_at).as_millis().max(1);
      let rate = u128::from(end) * 1000 / elapsed;
      self.status.write(&FlashStatus::Flashing {
        bytes_written: end,
        total_bytes: self.total_size,
        bytes_per_second: u64::try_from(rate).unwrap_or(u64::MAX),
      })?;
    }
    Ok(())
  }
}

/// # Errors
///
/// Returns an error if the delayed first buffer cannot be written back or the
/// device cannot be flushed.
fn finalise_device_writes(sink: &mut DeviceSink<'_>) -> Result<(), String> {
  if let Some(first_buffer) = sink.first_buffer.take() {
    sink
      .device
      .file
      .seek(SeekFrom::Start(0))
      .map_err(|e| format!("Failed to seek to start: {e}"))?;
    sink
      .device
      .file
      .write_all(&first_buffer)
      .map_err(|e| format!("Failed to write delayed first buffer: {e}"))?;
  }
  sink.device.file.flush().map_err(|e| format!("Final flush failed: {e}"))?;
  flush_device_to_media(&sink.device.file)?;
  Ok(())
}

#[cfg(target_os = "windows")]
/// # Errors
/// Returns an error if `FlushFileBuffers` rejects the handle.
fn flush_device_to_media(file: &std::fs::File) -> Result<(), String> {
  use std::os::windows::io::AsRawHandle;

  use windows::Win32::Foundation::HANDLE;
  use windows::Win32::Storage::FileSystem::FlushFileBuffers;

  let handle = HANDLE(file.as_raw_handle().cast());
  unsafe { FlushFileBuffers(handle) }.map_err(|e| format!("FlushFileBuffers failed: {e}"))
}

#[cfg(target_os = "macos")]
/// # Errors
/// Returns an error if both the macOS full-sync and fallback sync syscalls fail
/// for reasons other than an unsupported removable-device flush.
fn flush_device_to_media(file: &std::fs::File) -> Result<(), String> {
  use std::os::fd::AsRawFd;

  let full_sync_result = unsafe { libc::fcntl(file.as_raw_fd(), libc::F_FULLFSYNC) };
  if full_sync_result == 0 {
    return Ok(());
  }

  let full_sync_error = std::io::Error::last_os_error();
  match file.sync_all() {
    Ok(()) => Ok(()),
    Err(sync_error)
      if is_macos_unsupported_sync_error(&full_sync_error)
        && is_macos_unsupported_sync_error(&sync_error) =>
    {
      crate::log_warn!(
        "macOS final device sync unsupported after flashing; continuing after completed writes. F_FULLFSYNC failed: {full_sync_error}; fsync failed: {sync_error}"
      );
      Ok(())
    },
    Err(sync_error) => Err(format!(
      "Final sync failed: {sync_error}; F_FULLFSYNC also failed: {full_sync_error}"
    )),
  }
}

#[cfg(target_os = "macos")]
fn is_macos_unsupported_sync_error(error: &std::io::Error) -> bool {
  matches!(
    error.raw_os_error(),
    Some(code) if code == libc::ENOTTY || code == libc::ENOTSUP || code == libc::EINVAL
  )
}

#[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
/// # Errors
/// Returns an error if the device sync syscall fails.
fn flush_device_to_media(file: &std::fs::File) -> Result<(), String> {
  file.sync_all().map_err(|e| format!("Final sync failed: {e}"))
}

struct Image {
  file: std::fs::File,
  compressed: bool,
  size: u64,
  digest: [u8; 32],
}

/// # Errors
/// Rejects unreadable, corrupt or oversized images before erasing a card.
fn inspect_image(args: &FlashArgs, status: &mut StatusWriter) -> Result<Image, String> {
  let mut file = std::fs::File::open(&args.image).map_err(|e| e.to_string())?;
  let actual = file.metadata().map_err(|e| e.to_string())?.len();
  if args.image_size != 0 && actual != args.image_size {
    return Err("Firmware download changed size. Download it again.".into());
  }
  let compressed = args.image.to_lowercase().ends_with(".zst");
  status.write(&FlashStatus::Decompressing {
    bytes_processed: 0,
    total_bytes: 0,
  })?;
  let mut hash = Sha256::new();
  let mut decoded = 0;
  let size = stream_image(&mut file, compressed, |chunk| {
    status.check_cancelled()?;
    decoded += chunk.len() as u64;
    if args.expected_size.is_some_and(|capacity| decoded > capacity) {
      return Err("The firmware image is too large for the selected card.".into());
    }
    hash.update(chunk);
    Ok(())
  })?;
  Ok(Image {
    file,
    compressed,
    size,
    digest: hash.finalize().into(),
  })
}

/// # Errors
/// Fails on cancellation, short reads or any digest mismatch.
fn verify_device(
  file: &mut std::fs::File,
  image: &Image,
  status: &mut StatusWriter,
) -> Result<(), String> {
  file.rewind().map_err(|e| e.to_string())?;
  #[cfg(target_os = "linux")]
  {
    use std::os::fd::AsRawFd;
    // Drop clean pages after sync so read-back goes to the card.
    let result = unsafe { libc::posix_fadvise(file.as_raw_fd(), 0, 0, libc::POSIX_FADV_DONTNEED) };
    if result != 0 {
      return Err(format!(
        "Cannot prepare card read-back: {}",
        std::io::Error::from_raw_os_error(result)
      ));
    }
  }
  let mut hash = Sha256::new();
  let mut buffer = vec![0; crate::constants::READ_BUFFER_SIZE];
  let mut verified = 0;
  let mut last = Instant::now();
  while verified < image.size {
    status.check_cancelled()?;
    if verified == 0 || last.elapsed().as_millis() >= PROGRESS_THROTTLE_MS {
      status.write(&FlashStatus::Verifying {
        bytes_verified: verified,
        total_bytes: image.size,
      })?;
      last = Instant::now();
    }
    let count = (image.size - verified).min(buffer.len() as u64) as usize;
    file
      .read_exact(&mut buffer[..count])
      .map_err(|e| format!("Card read-back failed at byte {verified}: {e}"))?;
    hash.update(&buffer[..count]);
    verified += count as u64;
  }
  if <[u8; 32]>::from(hash.finalize()) != image.digest {
    return Err(
      "Card verification failed. The data read back differs from the firmware image.".into(),
    );
  }
  status.check_cancelled()
}

/// # Errors
/// Propagates write, sync, verification and progress reporting failures.
fn flash_image(
  status: &mut StatusWriter,
  device: &mut DeviceHandle,
  image: &mut Image,
  delay_first: bool,
) -> Result<(), String> {
  let mut sink = DeviceSink {
    device,
    status,
    bytes_written: 0,
    total_size: image.size,
    first_buffer: None,
    delay_first,
    started_at: Instant::now(),
    last_progress: Instant::now(),
  };
  let written = stream_image(&mut image.file, image.compressed, |chunk| sink.write_chunk(chunk))?;
  if written != image.size {
    return Err("Image changed after validation".into());
  }
  sink.status.check_cancelled()?;
  finalise_device_writes(&mut sink)?;
  verify_device(&mut device.file, image, status)?;
  status.write(&FlashStatus::Completed)
}

/// # Errors
/// Returns an error if image validation, device access, writing or verification fails.
pub fn run(args: &FlashArgs) -> Result<(), String> {
  let mut status = StatusWriter::new(Path::new(&args.status_file))?;
  status.write(&FlashStatus::Starting)?;
  // Windows clears the disk inside open_device. Validate the entire source first.
  let mut image = inspect_image(args, &mut status)?;
  super::drives::ensure_selected_flash_target(&args.device, args.expected_size)?;
  status.check_cancelled()?;
  #[cfg(target_os = "windows")]
  let mut device = open_device(&args.device, &status)?;
  #[cfg(not(target_os = "windows"))]
  let mut device = open_device(&args.device)?;
  flash_image(&mut status, &mut device, &mut image, cfg!(target_os = "windows"))
}

#[cfg(test)]
mod tests {
  #![allow(clippy::missing_panics_doc, clippy::missing_errors_doc)]
  use super::*;

  fn args(dir: &Path, name: &str, data: &[u8]) -> Result<FlashArgs, String> {
    let path = dir.join(name);
    std::fs::write(&path, data).map_err(|e| e.to_string())?;
    Ok(FlashArgs {
      image: path.display().to_string(),
      device: String::new(),
      status_file: dir.join("status").display().to_string(),
      image_size: data.len() as u64,
      expected_size: Some(8_000_000),
    })
  }

  fn card() -> Result<DeviceHandle, String> {
    Ok(DeviceHandle {
      file: tempfile::tempfile().map_err(|e| e.to_string())?,
      #[cfg(target_os = "windows")]
      _volume_handles: Vec::new(),
    })
  }

  // Single zstd frame containing an uncompressed three-byte block.
  const FRAME: &[u8] = &[0x28, 0xb5, 0x2f, 0xfd, 0x20, 3, 25, 0, 0, 1, 2, 3];

  #[test]
  fn verifies_expanded_data_including_delayed_first_block_and_tail() -> Result<(), String> {
    let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
    let mut raw = vec![7; crate::constants::READ_BUFFER_SIZE + 123];
    raw[0] = 9;
    for (name, source, expected) in [
      ("test.img", &raw[..], &raw[..]),
      ("test.img.zst", FRAME, &[1, 2, 3][..]),
    ] {
      let args = args(dir.path(), name, source)?;
      let mut status = StatusWriter::new(Path::new(&args.status_file))?;
      let mut image = inspect_image(&args, &mut status)?;
      let mut device = card()?;
      flash_image(&mut status, &mut device, &mut image, true)?;
      let log = std::fs::read_to_string(&args.status_file).map_err(|e| e.to_string())?;
      assert!(log.contains("verifying") && log.ends_with("{\"phase\":\"completed\"}\n"));
      device.file.rewind().map_err(|e| e.to_string())?;
      let mut actual = Vec::new();
      device.file.read_to_end(&mut actual).map_err(|e| e.to_string())?;
      assert_eq!(actual, expected);
      for offset in [0, image.size - 1] {
        device.file.seek(SeekFrom::Start(offset)).map_err(|e| e.to_string())?;
        device.file.write_all(&[0]).map_err(|e| e.to_string())?;
        assert!(verify_device(&mut device.file, &image, &mut status).is_err());
        device.file.seek(SeekFrom::Start(offset)).map_err(|e| e.to_string())?;
        device
          .file
          .write_all(&expected[offset as usize..=offset as usize])
          .map_err(|e| e.to_string())?;
      }
      device.file.set_len(image.size - 1).map_err(|e| e.to_string())?;
      assert!(verify_device(&mut device.file, &image, &mut status).is_err());
    }
    Ok(())
  }

  #[test]
  fn invalid_images_fail_before_opening_a_card() -> Result<(), String> {
    let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
    let mut status = StatusWriter::new(&dir.path().join("status"))?;
    for bytes in [&[][..], &FRAME[..10], &[FRAME, &[1]].concat()] {
      let args = args(dir.path(), "test.zst", bytes)?;
      assert!(inspect_image(&args, &mut status).is_err());
    }
    let mut args = args(dir.path(), "test.zst", FRAME)?;
    args.expected_size = Some(2);
    assert!(inspect_image(&args, &mut status).is_err());
    args.expected_size = None;
    args.image_size += 1;
    assert!(inspect_image(&args, &mut status).is_err());
    Ok(())
  }

  #[test]
  fn cancellation_and_changed_source_cannot_complete() -> Result<(), String> {
    let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
    let args = args(dir.path(), "test.img", b"original")?;
    let mut status = StatusWriter::new(Path::new(&args.status_file))?;
    let mut image = inspect_image(&args, &mut status)?;
    std::fs::write(&args.image, b"modified").map_err(|e| e.to_string())?;
    assert!(flash_image(&mut status, &mut card()?, &mut image, false).is_err());
    std::fs::write(dir.path().join("cancel.flag"), b"cancel").map_err(|e| e.to_string())?;
    assert_eq!(
      flash_image(&mut status, &mut card()?, &mut image, false),
      Err("Flash cancelled".into())
    );
    let log = std::fs::read_to_string(args.status_file).map_err(|e| e.to_string())?;
    assert!(!log.contains("completed"));
    Ok(())
  }

  /// # Panics
  /// Panics if a disk or one of its partitions is not matched.
  #[test]
  fn matches_the_disk_and_its_partitions() {
    assert!(is_device_or_partition("/dev/sda", "/dev/sda"));
    assert!(is_device_or_partition("/dev/sda1", "/dev/sda"));
    assert!(is_device_or_partition("/dev/sda12", "/dev/sda"));
    assert!(is_device_or_partition("/dev/mmcblk0p1", "/dev/mmcblk0"));
    assert!(is_device_or_partition("/dev/nvme0n1p2", "/dev/nvme0n1"));
  }

  /// # Panics
  /// Panics if another disk sharing the name prefix is matched.
  #[test]
  fn rejects_other_disks_that_share_a_prefix() {
    assert!(!is_device_or_partition("/dev/sdaa", "/dev/sda"));
    assert!(!is_device_or_partition("/dev/sdaa1", "/dev/sda"));
    assert!(!is_device_or_partition("/dev/mmcblk01", "/dev/mmcblk0"));
    assert!(!is_device_or_partition("/dev/mmcblk0p", "/dev/mmcblk0"));
    assert!(!is_device_or_partition("/dev/loop10", "/dev/loop1"));
    assert!(!is_device_or_partition("/dev/sdb1", "/dev/sda"));
  }
}
