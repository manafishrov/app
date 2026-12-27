use serde::{Deserialize, Serialize};

use super::capabilities::{CapabilityRequest, CapabilityResponse};
use crate::models::log::LogEntry;
use crate::models::rov_config::{McuBoard, PartialRovConfig, RovConfig, ThrusterTest};
use crate::models::toast::Toast;

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ConfigMutation<T> {
  pub mutation_id: String,
  pub config: T,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ConfigResponse {
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub mutation_id: Option<String>,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub error: Option<String>,
  pub config: RovConfig,
}

/// The image to flash to each ESC, and what each ESC called itself when the user decided.
/// ESCs in `chosen_by_hand`, counted from 1, could not say which board they are, so the user did.
#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct EscSelection {
  pub images: [Option<String>; 8],
  pub reported: [Option<String>; 8],
  pub chosen_by_hand: Vec<u8>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(tag = "type", content = "payload", rename_all = "camelCase")]
pub enum WebsocketMessage {
  CapabilityRequest(CapabilityRequest),
  CapabilityResponse(CapabilityResponse),
  CapabilityCatalog(serde_json::Value),
  CapabilitySamples(serde_json::Value),
  GetConfig,
  SetConfig(ConfigMutation<PartialRovConfig>),
  ImportConfig(ConfigMutation<serde_json::Value>),
  Config(ConfigResponse),
  ConfirmConfig(String),
  StartThrusterTest(ThrusterTest),
  CancelThrusterTest(ThrusterTest),
  ShowToast(Toast),
  LogMessage(LogEntry),
  FlashMcuFirmware(McuBoard),
  /// Flashes every ESC, on ROV firmware that cannot select them.
  FlashEscFirmware,
  /// Has its own type because such firmware would flash every ESC instead.
  FlashEscs(EscSelection),
  ScanEscs,
  EscScan(serde_json::Value),
}

#[cfg(test)]
mod tests {
  use super::{EscSelection, WebsocketMessage};

  #[test]
  /// # Panics
  ///
  /// Panics if a config acknowledgement does not serialize to its wire format.
  fn config_confirmation_includes_the_mutation_id() {
    assert_eq!(
      serde_json::to_value(WebsocketMessage::ConfirmConfig("mutation-1".to_string()))
        .expect("serialize"),
      serde_json::json!({"type": "confirmConfig", "payload": "mutation-1"})
    );
  }

  #[test]
  /// # Panics
  ///
  /// Panics if ESC messages do not serialize to the format the ROV reads.
  fn esc_messages_match_the_firmware() {
    let mut images = [const { None }; 8];
    images[4] = Some("am32/BOARD".to_string());
    let selection = EscSelection {
      images,
      reported: [const { None }; 8],
      chosen_by_hand: vec![5],
    };
    assert_eq!(
      serde_json::to_value(WebsocketMessage::FlashEscs(selection)).expect("serialize"),
      serde_json::json!({"type": "flashEscs", "payload": {
        "images": [null, null, null, null, "am32/BOARD", null, null, null],
        "reported": [null, null, null, null, null, null, null, null],
        "chosenByHand": [5],
      }})
    );
    assert_eq!(
      serde_json::to_value(WebsocketMessage::ScanEscs).expect("serialize"),
      serde_json::json!({"type": "scanEscs"})
    );
    assert_eq!(
      serde_json::to_value(WebsocketMessage::FlashEscFirmware).expect("serialize"),
      serde_json::json!({"type": "flashEscFirmware"})
    );
  }

  #[test]
  /// # Panics
  ///
  /// Panics if messages from firmware that still has regulator auto-tuning stop parsing.
  fn firmware_with_auto_tuning_stays_compatible() {
    let toast = serde_json::json!({"type": "showToast", "payload": {
      "identifier": "auto-tuning",
      "variant": "loading",
      "content": {"messageKey": "toasts_auto_tuning_starting"},
      "action": {"messageType": "cancelRegulatorAutoTuning", "labelKey": "common_cancel"},
    }});
    assert!(matches!(
      serde_json::from_value::<WebsocketMessage>(toast),
      Ok(WebsocketMessage::ShowToast(_))
    ));
    // The handler logs and ignores messages it no longer knows.
    let axis = serde_json::json!({"kp": 1.0, "ki": 0.0, "kd": 0.0, "rate": 1.0});
    let suggestions = serde_json::json!({"type": "regulatorSuggestions", "payload": {
      "pitch": axis, "roll": axis, "yaw": axis, "depth": axis,
    }});
    assert!(serde_json::from_value::<WebsocketMessage>(suggestions).is_err());
  }
}
