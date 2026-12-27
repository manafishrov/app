use std::time::Duration;
use tauri::State;
use tokio::sync::{mpsc::Sender, oneshot};
use tokio::time::timeout;

use crate::log_error;
use crate::models::actions::DirectionVector;
use crate::models::rov_config::{McuBoard, PartialRovConfig, ThrusterTest};
use crate::websocket::client::{
  DirectionVectorInput, DirectionVectorSendChannelState, MessageSendChannelState, OutboundMessage,
};
use crate::websocket::message::ConfigMutation;
use crate::websocket::message::EscSelection;
use crate::websocket::message::WebsocketMessage;

const MESSAGE_QUEUE_TIMEOUT: Duration = Duration::from_secs(2);
const MESSAGE_DELIVERY_TIMEOUT: Duration = Duration::from_secs(5);

/// # Errors
/// Returns an error if the WebSocket client has stopped receiving control input.
fn publish_direction_input(
  tx: &tokio::sync::watch::Sender<DirectionVectorInput>,
  input: DirectionVectorInput,
) -> Result<(), String> {
  if tx.is_closed() {
    return Err("The WebSocket client stopped receiving control input.".to_string());
  }
  // Compare and publish under the same lock. An older IPC call must never
  // resume between those operations and overwrite a newer stop.
  tx.send_if_modified(|current| {
    if input.sequence <= current.sequence {
      return false;
    }
    *current = input;
    true
  });
  Ok(())
}

/// # Errors
/// Returns an error if the websocket send channel is unavailable.
async fn send_message(
  tx: &Sender<OutboundMessage>,
  message: WebsocketMessage,
  label: &str,
) -> Result<(), String> {
  timeout(
    MESSAGE_QUEUE_TIMEOUT,
    tx.send(OutboundMessage {
      message,
      sent: None,
    }),
  )
  .await
  .map_err(|_| format!("Timed out queueing {label}; reconnect to the ROV and try again"))?
  .map_err(|error| {
    log_error!("Failed to send {label}: {error}");
    error.to_string()
  })
}

/// Queue a message and wait until the active WebSocket has written it.
///
/// # Errors
/// Returns an error if the message cannot be queued or its delivery fails.
pub(crate) async fn send_message_and_wait(
  tx: &Sender<OutboundMessage>,
  message: WebsocketMessage,
  label: &str,
) -> Result<(), String> {
  let (sent_tx, sent_rx) = oneshot::channel();
  timeout(
    MESSAGE_QUEUE_TIMEOUT,
    tx.send(OutboundMessage {
      message,
      sent: Some(sent_tx),
    }),
  )
  .await
  .map_err(|_| format!("Timed out queueing {label}; reconnect to the ROV and try again"))?
  .map_err(|error| {
    log_error!("Failed to queue {label}: {error}");
    error.to_string()
  })?;

  timeout(MESSAGE_DELIVERY_TIMEOUT, sent_rx)
    .await
    .map_err(|_| format!("Timed out sending {label} to the ROV; the connection is being retried"))?
    .map_err(|error| {
      log_error!("Failed to confirm {label} delivery: {error}");
      error.to_string()
    })?
}

/// # Errors
/// Returns an error if the websocket send channel is unavailable.
pub async fn handle_send_direction_vector(
  state: &State<'_, DirectionVectorSendChannelState>,
  payload: DirectionVector,
  fresh_since_ms: u64,
  sequence: u64,
) -> Result<(), String> {
  // WebView Date.now() and the native clock are on the same device. Charge
  // time spent in the IPC queue before switching to a monotonic deadline.
  let received = std::time::Instant::now();
  let age = std::time::SystemTime::now()
    .duration_since(std::time::UNIX_EPOCH)
    .ok()
    .and_then(|elapsed| elapsed.checked_sub(Duration::from_millis(fresh_since_ms)))
    .unwrap_or(Duration::MAX);
  publish_direction_input(&state.tx, DirectionVectorInput::active(payload, sequence, received, age))
}

/// # Errors
/// Returns an error if the WebSocket client has stopped receiving control input.
pub async fn handle_deactivate_direction_vector(
  state: &State<'_, DirectionVectorSendChannelState>,
  sequence: u64,
) -> Result<(), String> {
  publish_direction_input(&state.tx, DirectionVectorInput::inactive(sequence))
}

/// # Errors
/// Returns an error if the websocket send channel is unavailable.
pub async fn handle_request_rov_config(
  state: &State<'_, MessageSendChannelState>,
) -> Result<(), String> {
  send_message(&state.tx, WebsocketMessage::GetConfig, "GetConfig").await
}

/// # Errors
/// Returns an error if the websocket send channel is unavailable.
pub async fn handle_set_rov_config(
  state: &State<'_, MessageSendChannelState>,
  payload: PartialRovConfig,
  mutation_id: String,
) -> Result<(), String> {
  send_message_and_wait(
    &state.tx,
    WebsocketMessage::SetConfig(ConfigMutation {
      mutation_id,
      config: payload,
    }),
    "SetConfig",
  )
  .await
}

/// # Errors
/// Returns an error if the websocket send channel is unavailable.
pub async fn handle_import_rov_config(
  state: &State<'_, MessageSendChannelState>,
  payload: serde_json::Value,
  mutation_id: String,
) -> Result<(), String> {
  send_message_and_wait(
    &state.tx,
    WebsocketMessage::ImportConfig(ConfigMutation {
      mutation_id,
      config: payload,
    }),
    "ImportConfig",
  )
  .await
}

/// # Errors
/// Returns an error if the config acknowledgement cannot reach the ROV.
pub async fn handle_confirm_rov_config(
  state: &State<'_, MessageSendChannelState>,
  mutation_id: String,
) -> Result<(), String> {
  send_message_and_wait(&state.tx, WebsocketMessage::ConfirmConfig(mutation_id), "ConfirmConfig")
    .await
}

/// # Errors
/// Returns an error if the websocket send channel is unavailable.
pub async fn handle_start_thruster_test(
  state: &State<'_, MessageSendChannelState>,
  payload: ThrusterTest,
) -> Result<(), String> {
  send_message_and_wait(
    &state.tx,
    WebsocketMessage::StartThrusterTest(payload),
    "StartThrusterTest",
  )
  .await
}

/// # Errors
/// Returns an error if the websocket send channel is unavailable.
pub async fn handle_cancel_thruster_test(
  state: &State<'_, MessageSendChannelState>,
  payload: ThrusterTest,
) -> Result<(), String> {
  send_message_and_wait(
    &state.tx,
    WebsocketMessage::CancelThrusterTest(payload),
    "CancelThrusterTest",
  )
  .await
}

/// # Errors
/// Returns an error if the websocket send channel is unavailable.
pub async fn handle_flash_mcu_firmware(
  state: &State<'_, MessageSendChannelState>,
  payload: McuBoard,
) -> Result<(), String> {
  send_message_and_wait(&state.tx, WebsocketMessage::FlashMcuFirmware(payload), "FlashMcuFirmware")
    .await
}

/// # Errors
/// Returns an error if the websocket send channel is unavailable.
pub async fn handle_flash_esc_firmware(
  state: &State<'_, MessageSendChannelState>,
) -> Result<(), String> {
  send_message_and_wait(&state.tx, WebsocketMessage::FlashEscFirmware, "FlashEscFirmware").await
}

/// # Errors
/// Returns an error if the websocket send channel is unavailable.
pub async fn handle_flash_escs(
  state: &State<'_, MessageSendChannelState>,
  payload: EscSelection,
) -> Result<(), String> {
  send_message_and_wait(&state.tx, WebsocketMessage::FlashEscs(payload), "FlashEscs").await
}

/// # Errors
/// Returns an error if the websocket send channel is unavailable.
pub async fn handle_scan_escs(state: &State<'_, MessageSendChannelState>) -> Result<(), String> {
  send_message_and_wait(&state.tx, WebsocketMessage::ScanEscs, "ScanEscs").await
}

#[cfg(test)]
mod tests {
  use super::*;

  /// # Panics
  /// Panics if delayed IPC can replace a newer sample or reactivate a stopped session.
  #[test]
  fn direction_channel_keeps_the_latest_input_including_stops() {
    let (tx, rx) = tokio::sync::watch::channel(DirectionVectorInput::inactive(0));
    let now = std::time::Instant::now();
    let sample =
      |vector, sequence| DirectionVectorInput::active(vector, sequence, now, Duration::ZERO);
    let latest = [0.9; 8];
    publish_direction_input(&tx, sample([0.1; 8], 1)).expect("publish first input");
    publish_direction_input(&tx, sample(latest, 2)).expect("publish latest input");
    assert_eq!(rx.borrow().vector_for_tick(false, now), (Some(latest), true));

    publish_direction_input(&tx, DirectionVectorInput::inactive(3)).expect("deactivate input");
    publish_direction_input(&tx, sample(latest, 2)).expect("drop stale input");
    publish_direction_input(&tx, sample(latest, 3)).expect("drop duplicate input");
    assert_eq!(rx.borrow().vector_for_tick(true, now), (Some([0.0; 8]), false));
  }

  /// # Panics
  /// Panics if the message isn't queued, acknowledged, or completed successfully.
  #[tokio::test]
  async fn send_message_waits_for_websocket_delivery() {
    let (tx, mut rx) = tokio::sync::mpsc::channel(1);
    let send_task = tokio::spawn(async move {
      send_message_and_wait(&tx, WebsocketMessage::GetConfig, "GetConfig").await
    });

    let outbound = rx.recv().await.expect("queued websocket message");
    assert!(!send_task.is_finished());
    outbound
      .sent
      .expect("delivery acknowledgement")
      .send(Ok(()))
      .expect("waiting sender");

    assert_eq!(send_task.await.expect("send task"), Ok(()));
  }

  /// # Panics
  /// Panics if the message isn't queued or the delivery failure isn't propagated.
  #[tokio::test]
  async fn send_message_returns_websocket_delivery_failure() {
    let (tx, mut rx) = tokio::sync::mpsc::channel(1);
    let send_task = tokio::spawn(async move {
      send_message_and_wait(&tx, WebsocketMessage::GetConfig, "GetConfig").await
    });

    let outbound = rx.recv().await.expect("queued websocket message");
    outbound
      .sent
      .expect("delivery acknowledgement")
      .send(Err("delivery failed".to_string()))
      .expect("waiting sender");

    assert_eq!(send_task.await.expect("send task"), Err("delivery failed".to_string()));
  }
}
