use std::fs::File;
use std::io::{BufRead, BufReader, Read, Seek};

use ruzstd::decoding::StreamingDecoder;

use crate::constants::READ_BUFFER_SIZE;

/// Decode whole frames, coalescing short decoder reads for raw disk writes.
/// The manifest length describes the download, not the expanded disk image.
///
/// # Errors
/// Returns an error for truncated, empty or corrupt images and rejected chunks.
pub fn stream_image(
  file: &mut File,
  compressed: bool,
  mut chunk: impl FnMut(&[u8]) -> Result<(), String>,
) -> Result<u64, String> {
  file.rewind().map_err(|e| e.to_string())?;
  let mut source = BufReader::with_capacity(READ_BUFFER_SIZE, file);
  let mut buffer = vec![0; READ_BUFFER_SIZE];
  let mut used = 0;
  let mut total = 0;
  let mut drain = |reader: &mut dyn Read| -> Result<u64, String> {
    let mut count = 0;
    loop {
      let n = reader.read(&mut buffer[used..]).map_err(|e| e.to_string())?;
      if n == 0 {
        return Ok(count);
      }
      used += n;
      count += n as u64;
      if used == buffer.len() {
        chunk(&buffer)?;
        used = 0;
      }
    }
  };
  if compressed {
    while !source.fill_buf().map_err(|e| e.to_string())?.is_empty() {
      let mut decoder = StreamingDecoder::new(&mut source).map_err(|e| e.to_string())?;
      let size = decoder.decoder.content_size();
      let frame_bytes = drain(&mut decoder)?;
      if size != 0 && frame_bytes != size {
        return Err("Firmware frame has an unexpected length".into());
      }
      if let Some(expected) = decoder.decoder.get_checksum_from_data()
        && Some(expected) != decoder.decoder.get_calculated_checksum()
      {
        return Err("Corrupt firmware frame".into());
      }
      total += frame_bytes;
    }
  } else {
    total = drain(&mut source)?;
  }
  if total == 0 {
    return Err("Empty firmware image".into());
  }
  if used != 0 {
    chunk(&buffer[..used])?;
  }
  Ok(total)
}
