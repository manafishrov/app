use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use super::capabilities::{CapabilityState, action_message};
use futures_util::{Sink, SinkExt, StreamExt};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::{
  mpsc::{self, Receiver},
  oneshot, watch,
};
use tokio::time::{MissedTickBehavior, interval, sleep, timeout};
use tokio_tungstenite::tungstenite::{self, Message};
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream, connect_async};

use super::handler::handle_message;
use super::message::WebsocketMessage;
use crate::config::get_config_from_file;
use crate::models::actions::DirectionVector;
use crate::models::config::Config;
use crate::{log_info, log_warn};

const DIRECTION_VECTOR_SEND_INTERVAL: Duration = Duration::from_micros(16_667);
const DIRECTION_VECTOR_INPUT_TIMEOUT: Duration = Duration::from_millis(200);
const PING_INTERVAL: Duration = Duration::from_secs(2);
const RECEIVE_TIMEOUT: Duration = Duration::from_secs(6);
const WEBSOCKET_WRITE_TIMEOUT: Duration = Duration::from_secs(3);

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct ConnectionStatus {
  is_connected: bool,
  delay: Option<u128>,
}

pub struct MessageSendChannelState {
  pub tx: mpsc::Sender<OutboundMessage>,
}

pub struct OutboundMessage {
  pub message: WebsocketMessage,
  pub sent: Option<oneshot::Sender<Result<(), String>>>,
}

pub struct DirectionVectorSendChannelState {
  pub tx: watch::Sender<DirectionVectorInput>,
}

#[derive(Clone, Copy, Debug)]
pub struct DirectionVectorInput {
  pub(super) sequence: u64,
  vector: DirectionVector,
  updated_at: Instant,
  active: bool,
}

impl DirectionVectorInput {
  pub(crate) fn active(vector: DirectionVector, sequence: u64) -> Self {
    Self {
      sequence,
      vector,
      updated_at: Instant::now(),
      active: true,
    }
  }

  pub(crate) fn inactive(sequence: u64) -> Self {
    Self {
      sequence,
      vector: [0.0; 8],
      updated_at: Instant::now(),
      active: false,
    }
  }

  fn current_vector(self, now: Instant) -> DirectionVector {
    if now.duration_since(self.updated_at) <= DIRECTION_VECTOR_INPUT_TIMEOUT {
      self.vector
    } else {
      [0.0; 8]
    }
  }

  pub(crate) fn vector_for_tick(
    self,
    was_active: bool,
    now: Instant,
  ) -> (Option<DirectionVector>, bool) {
    if self.active {
      (Some(self.current_vector(now)), true)
    } else if was_active {
      (Some([0.0; 8]), false)
    } else {
      (None, false)
    }
  }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum MessageSendOutcome {
  Sent,
  SerializationFailed,
  ConnectionFailed,
}

fn direction_session_state_after_send(
  current: bool,
  next: bool,
  outcome: MessageSendOutcome,
) -> bool {
  if outcome == MessageSendOutcome::Sent {
    next
  } else {
    current
  }
}

fn emit_connection_status(app: &AppHandle, is_connected: bool, delay: Option<u128>) {
  app.state::<CapabilityState>().set_connected(is_connected);
  if let Err(error) = app.emit(
    "rov_connection_status_updated",
    ConnectionStatus {
      is_connected,
      delay,
    },
  ) {
    log_warn!("Failed to emit connection status: {error}");
  }
}

/// The firmware completes the WebSocket handshake before it decides whether this
/// app may operate the ROV, and closes a second operator with 1008. A rejected
/// session must never reach the UI as connected, or every retry briefly shows
/// the live overlay. Only a frame from the running session confirms it.
#[derive(Default)]
struct SessionAcceptance {
  confirmed: bool,
}

impl SessionAcceptance {
  /// Returns true for the first frame that proves the ROV accepted the session.
  fn confirms(&mut self, message: &Result<Message, tungstenite::Error>) -> bool {
    if self.confirmed
      || !matches!(message, Ok(Message::Text(_) | Message::Binary(_) | Message::Pong(_)))
    {
      return false;
    }
    self.confirmed = true;
    true
  }
}

fn connection_url(config: &Config) -> String {
  format!("ws://{}:{}", config.ip_address, config.web_socket_port)
}

fn config_requires_reconnect(next: &Config, current: &Config) -> bool {
  next.ip_address != current.ip_address || next.web_socket_port != current.web_socket_port
}

fn current_timestamp_ms() -> u128 {
  SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis()
}

async fn send_text_message<S>(
  write: &mut S,
  app: &AppHandle,
  message_text: String,
  error_label: &str,
) -> bool
where
  S: Sink<Message, Error = tungstenite::Error> + Unpin,
{
  match timeout(WEBSOCKET_WRITE_TIMEOUT, write.send(Message::Text(message_text.into()))).await {
    Ok(Ok(())) => true,
    Ok(Err(error)) => {
      log_warn!("Websocket send error{}: {}. Reconnecting...", error_label, error);
      emit_connection_status(app, false, None);
      false
    },
    Err(_) => {
      log_warn!("Websocket send timed out{}. Reconnecting...", error_label);
      emit_connection_status(app, false, None);
      false
    },
  }
}

async fn send_serialized_message<S>(
  write: &mut S,
  app: &AppHandle,
  message: &WebsocketMessage,
  serialize_label: &str,
  error_label: &str,
) -> MessageSendOutcome
where
  S: Sink<Message, Error = tungstenite::Error> + Unpin,
{
  let message_text = match serde_json::to_string(message) {
    Ok(text) => text,
    Err(error) => {
      log_warn!("Failed to serialize {}: {}", serialize_label, error);
      return MessageSendOutcome::SerializationFailed;
    },
  };

  if send_text_message(write, app, message_text, error_label).await {
    MessageSendOutcome::Sent
  } else {
    MessageSendOutcome::ConnectionFailed
  }
}

fn complete_outbound_message(
  completion: Option<oneshot::Sender<Result<(), String>>>,
  outcome: MessageSendOutcome,
) -> bool {
  let result = match outcome {
    MessageSendOutcome::Sent => Ok(()),
    MessageSendOutcome::SerializationFailed => {
      Err("Failed to serialize message for the ROV.".to_string())
    },
    MessageSendOutcome::ConnectionFailed => Err("Failed to send message to the ROV.".to_string()),
  };

  if let Some(completion) = completion {
    let _ = completion.send(result);
  }

  outcome == MessageSendOutcome::ConnectionFailed
}

fn outbound_completion_cancelled(completion: Option<&oneshot::Sender<Result<(), String>>>) -> bool {
  completion.is_some_and(oneshot::Sender::is_closed)
}

async fn send_ping<S>(write: &mut S, app: &AppHandle, last_frame: Instant) -> bool
where
  S: Sink<Message, Error = tungstenite::Error> + Unpin,
{
  // TCP can keep accepting local writes after a cable is unplugged.
  if last_frame.elapsed() >= RECEIVE_TIMEOUT {
    log_warn!("No WebSocket frames for six seconds. Reconnecting...");
    emit_connection_status(app, false, None);
    return false;
  }
  let ping_data = current_timestamp_ms().to_string().into_bytes();

  match timeout(WEBSOCKET_WRITE_TIMEOUT, write.send(Message::Ping(ping_data.into()))).await {
    Ok(Ok(())) => true,
    Ok(Err(error)) => {
      log_warn!("Failed to send ping: {}. Reconnecting...", error);
      emit_connection_status(app, false, None);
      false
    },
    Err(_) => {
      log_warn!("Timed out sending ping. Reconnecting...");
      emit_connection_status(app, false, None);
      false
    },
  }
}

async fn handle_incoming_message<S>(
  write: &mut S,
  app: &AppHandle,
  acceptance: &mut SessionAcceptance,
  message: Result<Message, tungstenite::Error>,
) -> bool
where
  S: Sink<Message, Error = tungstenite::Error> + Unpin,
{
  if acceptance.confirms(&message) {
    emit_connection_status(app, true, None);
  }
  match message {
    Ok(message) if message.is_text() || message.is_binary() => {
      if let Some(response) = handle_message(app, message).await {
        match timeout(WEBSOCKET_WRITE_TIMEOUT, write.send(response)).await {
          Ok(Ok(())) => {},
          Ok(Err(error)) => {
            log_warn!("Websocket send error: {}. Reconnecting...", error);
            emit_connection_status(app, false, None);
            return false;
          },
          Err(_) => {
            log_warn!("Websocket response send timed out. Reconnecting...");
            emit_connection_status(app, false, None);
            return false;
          },
        }
      }
    },
    Ok(Message::Close(frame)) => {
      match frame {
        Some(frame) => log_warn!(
          "Websocket connection closed by peer ({} {}). Reconnecting...",
          u16::from(frame.code),
          frame.reason
        ),
        None => log_warn!("Websocket connection closed by peer. Reconnecting..."),
      }
      emit_connection_status(app, false, None);
      return false;
    },
    Ok(message) if message.is_pong() => {
      if let Ok(timestamp_str) = String::from_utf8(message.into_data().to_vec())
        && let Ok(sent_timestamp_ms) = timestamp_str.parse::<u128>()
      {
        let rtt = current_timestamp_ms().saturating_sub(sent_timestamp_ms);
        emit_connection_status(app, true, Some(rtt));
      }
    },
    Ok(_) => {},
    Err(error) => {
      log_warn!("Websocket read error: {}. Reconnecting...", error);
      emit_connection_status(app, false, None);
      return false;
    },
  }

  true
}

/// Android sends traffic over Wi-Fi rather than an ethernet link without
/// internet, so ask the native side to route the app over the tether that
/// reaches the ROV.
#[cfg(mobile)]
async fn route_to_rov(app: &AppHandle, address: &str) {
  use tauri_plugin_manafish_mobile::MobileExt;

  if let Err(error) = app.mobile().set_rov_address(address).await {
    log_warn!("Failed to route traffic to the ROV: {error}");
  }
}

async fn connect_socket(
  app: &AppHandle,
  url: &str,
) -> Option<WebSocketStream<MaybeTlsStream<tokio::net::TcpStream>>> {
  log_info!("Attempting to connect to {url}");
  let error = match timeout(Duration::from_secs(5), connect_async(url)).await {
    Ok(Ok((stream, _))) => {
      log_info!("Successfully connected to {url}");
      return Some(stream);
    },
    Ok(Err(error)) => error.to_string(),
    Err(_) => "connection timed out".into(),
  };
  log_info!("WebSocket connect error: {error}. Retrying...");
  emit_connection_status(app, false, None);
  None
}

pub async fn start_websocket_client(
  app: AppHandle,
  mut config_rx: Receiver<Config>,
  mut message_rx: Receiver<OutboundMessage>,
  direction_vector_rx: watch::Receiver<DirectionVectorInput>,
) {
  let mut config = get_config_from_file();
  let mut direction_session_active = false;

  loop {
    #[cfg(mobile)]
    route_to_rov(&app, &config.ip_address).await;
    let url = connection_url(&config);
    let Some(ws_stream) = connect_socket(&app, &url).await else {
      if let Some(new_config) = wait_before_retry(&mut config_rx).await {
        config = new_config;
      }
      continue;
    };

    let mut acceptance = SessionAcceptance::default();
    let (mut write, mut read) = ws_stream.split();

    let mut last_frame = Instant::now();
    let mut ping_timer = interval(PING_INTERVAL);
    ping_timer.tick().await;
    let mut direction_timer = interval(DIRECTION_VECTOR_SEND_INTERVAL);
    direction_timer.set_missed_tick_behavior(MissedTickBehavior::Skip);

    loop {
      tokio::select! {
          Some(new_config) = config_rx.recv() => {
            if config_requires_reconnect(&new_config, &config) {
              log_info!("WebSocket config updated. Reconnecting websocket.");
              config = new_config;
              emit_connection_status(&app, false, None);
              break;
            }
            config = new_config;
          }
          Some(outbound) = message_rx.recv() => {
              if let WebsocketMessage::CapabilityRequest(request) = &outbound.message
                && !app.state::<CapabilityState>().is_pending(&request.request_id) {
                continue;
              }
              if outbound_completion_cancelled(outbound.sent.as_ref()) {
                log_warn!("Dropping an outbound command after its caller timed out.");
                continue;
              }
              let outcome = send_serialized_message(
                &mut write,
                &app,
                &outbound.message,
                "message",
                "",
              ).await;
              if complete_outbound_message(outbound.sent, outcome) {
                break;
              }
          }
          _ = direction_timer.tick() => {
              let (direction_vector, is_active) = direction_vector_rx
                .borrow()
                .vector_for_tick(direction_session_active, Instant::now());
              let Some(direction_vector) = direction_vector else {
                continue;
              };
              let outcome = send_serialized_message(
                &mut write,
                &app,
                &action_message("rov.direction", &serde_json::json!(direction_vector)),
                "direction vector",
                " (direction vector)",
              ).await;
              direction_session_active = direction_session_state_after_send(
                direction_session_active,
                is_active,
                outcome,
              );
              if outcome == MessageSendOutcome::ConnectionFailed {
                break;
              }
          }
          _ = ping_timer.tick() => {
              if !send_ping(&mut write, &app, last_frame).await {
                break;
              }
          }
          message = read.next() => {
              let Some(message) = message else {
                emit_connection_status(&app, false, None);
                break;
              };
              last_frame = Instant::now();
              if !handle_incoming_message(&mut write, &app, &mut acceptance, message).await {
                break;
              }
          }
      }
    }
    // A successful handshake can still be rejected by the single-operator
    // server. Back off just as for a failed handshake, unless the target changed.
    if !acceptance.confirmed
      && connection_url(&config) == url
      && let Some(new_config) = wait_before_retry(&mut config_rx).await
    {
      config = new_config;
    }
  }
}

async fn wait_before_retry(rx: &mut Receiver<Config>) -> Option<Config> {
  tokio::select! {
      Some(new_config) = rx.recv() => {
          log_info!("Config updated, retrying immediately.");
          Some(new_config)
      },
      () = sleep(Duration::from_secs(3)) => {
          log_info!("3 seconds passed, retrying connection.");
          None
      }
  }
}

#[cfg(test)]
mod tests {
  use super::*;
  use tokio::net::TcpListener;
  use tokio_tungstenite::accept_async;
  use tokio_tungstenite::tungstenite::protocol::{CloseFrame, frame::coding::CloseCode};

  /// Connects to a local server that behaves like the firmware after the
  /// handshake, and reports whether the app would show the ROV as connected.
  ///
  /// # Panics
  /// Panics if the local WebSocket test server cannot accept a connection or send its frame.
  async fn session_reported_connected(first_server_frame: Message) -> bool {
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind test server");
    let address = listener.local_addr().expect("test server address");
    let server = tokio::spawn(async move {
      let (stream, _) = listener.accept().await.expect("accept test client");
      let mut socket = accept_async(stream).await.expect("server handshake");
      socket.send(first_server_frame).await.expect("send first frame");
      let _ = socket.next().await;
    });

    let (socket, _) = connect_async(format!("ws://{address}"))
      .await
      .expect("handshake completes before the ROV decides");
    let (_, mut read) = socket.split();
    let mut acceptance = SessionAcceptance::default();
    let mut reported_connected = false;
    while let Ok(Some(message)) = timeout(Duration::from_secs(2), read.next()).await {
      let closed = matches!(message, Ok(Message::Close(_)) | Err(_));
      reported_connected |= acceptance.confirms(&message);
      if closed || reported_connected {
        break;
      }
    }
    server.abort();
    reported_connected
  }

  /// # Panics
  /// Panics if a ROV that rejects a second operator after the handshake is
  /// briefly shown as connected, which made the overlay flicker on every retry.
  #[tokio::test]
  async fn rejected_operator_is_never_reported_connected() {
    let rejection = Message::Close(Some(CloseFrame {
      code: CloseCode::Policy,
      reason: "Another operator is connected".into(),
    }));

    assert!(!session_reported_connected(rejection).await);
  }

  /// # Panics
  /// Panics if an accepted session is not reported as soon as the ROV speaks.
  #[tokio::test]
  async fn accepted_session_is_reported_on_first_frame() {
    let config = Message::Text(r#"{"type":"config","payload":{}}"#.into());

    assert!(session_reported_connected(config).await);
  }

  /// # Panics
  /// Panics if the connected status is announced more than once per session or
  /// for frames that do not prove the ROV accepted it.
  #[test]
  fn session_is_confirmed_once_by_a_frame_from_the_rov() {
    let mut acceptance = SessionAcceptance::default();
    assert!(!acceptance.confirms(&Ok(Message::Ping(Vec::new().into()))));
    assert!(!acceptance.confirms(&Err(tungstenite::Error::ConnectionClosed)));
    assert!(acceptance.confirms(&Ok(Message::Pong(Vec::new().into()))));
    assert!(!acceptance.confirms(&Ok(Message::Text("{}".into()))));
  }

  /// # Panics
  /// Panics if an outbound command remains eligible after its waiting caller exits.
  #[test]
  fn cancelled_outbound_completion_is_detected() {
    let (completion, receiver) = oneshot::channel::<Result<(), String>>();
    let active = Some(completion);
    assert!(!outbound_completion_cancelled(active.as_ref()));

    drop(receiver);
    assert!(outbound_completion_cancelled(active.as_ref()));
  }

  /// # Panics
  /// Panics if stale control input is not replaced with a neutral vector.
  #[test]
  fn stale_direction_input_is_neutralized() {
    let input = DirectionVectorInput {
      sequence: 1,
      vector: [0.75; 8],
      updated_at: Instant::now(),
      active: true,
    };

    let observed = input.current_vector(input.updated_at + Duration::from_millis(201));
    assert!(observed.iter().all(|value| value.abs() < f32::EPSILON));
  }

  /// # Panics
  /// Panics if an inactive control session emits more than one neutral vector.
  #[test]
  fn inactive_direction_session_emits_one_final_neutral_vector() {
    let input = DirectionVectorInput::inactive(0);

    let (final_vector, active) = input.vector_for_tick(true, Instant::now());
    assert_eq!(final_vector, Some([0.0; 8]));
    assert!(!active);

    let (next_vector, active) = input.vector_for_tick(active, Instant::now());
    assert_eq!(next_vector, None);
    assert!(!active);
  }

  /// # Panics
  /// Panics if a failed final-neutral write is not retried after reconnecting.
  #[test]
  fn failed_final_neutral_is_retried_after_reconnect() {
    let input = DirectionVectorInput::inactive(0);
    let mut active = true;

    let (first_vector, next_active) = input.vector_for_tick(active, Instant::now());
    assert_eq!(first_vector, Some([0.0; 8]));
    active =
      direction_session_state_after_send(active, next_active, MessageSendOutcome::ConnectionFailed);
    assert!(active);

    let (retry_vector, next_active) = input.vector_for_tick(active, Instant::now());
    assert_eq!(retry_vector, Some([0.0; 8]));
    active = direction_session_state_after_send(active, next_active, MessageSendOutcome::Sent);
    assert!(!active);

    let (next_vector, _) = input.vector_for_tick(active, Instant::now());
    assert_eq!(next_vector, None);
  }

  /// # Panics
  /// Panics if serialization failure is not returned to the waiting sender.
  #[tokio::test]
  async fn serialization_failure_is_reported_without_reconnecting() {
    let (sent_tx, sent_rx) = oneshot::channel();

    let should_reconnect =
      complete_outbound_message(Some(sent_tx), MessageSendOutcome::SerializationFailed);

    assert!(!should_reconnect);
    assert_eq!(
      sent_rx.await.expect("delivery acknowledgement"),
      Err("Failed to serialize message for the ROV.".to_string())
    );
  }

  /// # Panics
  /// Panics if a connection failure is not returned to the waiting sender.
  #[tokio::test]
  async fn connection_failure_is_reported_and_reconnects() {
    let (sent_tx, sent_rx) = oneshot::channel();

    let should_reconnect =
      complete_outbound_message(Some(sent_tx), MessageSendOutcome::ConnectionFailed);

    assert!(should_reconnect);
    assert_eq!(
      sent_rx.await.expect("delivery acknowledgement"),
      Err("Failed to send message to the ROV.".to_string())
    );
  }
}
