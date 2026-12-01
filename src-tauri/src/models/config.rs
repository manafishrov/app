use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::version::current_app_version;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub enum KeyboardKey {
  KeyA,
  KeyB,
  KeyC,
  KeyD,
  KeyE,
  KeyF,
  KeyG,
  KeyH,
  KeyI,
  KeyJ,
  KeyK,
  KeyL,
  KeyM,
  KeyN,
  KeyO,
  KeyP,
  KeyQ,
  KeyR,
  KeyS,
  KeyT,
  KeyU,
  KeyV,
  KeyW,
  KeyX,
  KeyY,
  KeyZ,
  Digit1,
  Digit2,
  Digit3,
  Digit4,
  Digit5,
  Digit6,
  Digit7,
  Digit8,
  Digit9,
  Digit0,
  F1,
  F2,
  F3,
  F4,
  F5,
  F6,
  F7,
  F8,
  F9,
  F10,
  F11,
  F12,
  Enter,
  Escape,
  Backspace,
  Tab,
  Space,
  Minus,
  Equal,
  BracketLeft,
  BracketRight,
  Backslash,
  Semicolon,
  Quote,
  Backquote,
  Comma,
  Period,
  Slash,
  CapsLock,
  ArrowRight,
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  ControlLeft,
  ShiftLeft,
  AltLeft,
  MetaLeft,
  ControlRight,
  ShiftRight,
  AltRight,
  MetaRight,
  PrintScreen,
  ScrollLock,
  Pause,
  Insert,
  Home,
  PageUp,
  Delete,
  End,
  PageDown,
  NumLock,
  NumpadDivide,
  NumpadMultiply,
  NumpadSubtract,
  NumpadAdd,
  NumpadEnter,
  Numpad1,
  Numpad2,
  Numpad3,
  Numpad4,
  Numpad5,
  Numpad6,
  Numpad7,
  Numpad8,
  Numpad9,
  Numpad0,
  NumpadDecimal,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub enum GamepadInputType {
  Button(u8),
  Axis(u8),
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct KeyboardInput {
  pub key: KeyboardKey,
  pub min_value: f32,
  pub max_value: f32,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GamepadInput {
  pub input: GamepadInputType,
  pub min_value: f32,
  pub max_value: f32,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase", default)]
pub struct KeyboardBindings {
  pub surge_forward: Option<KeyboardInput>,
  pub surge_backward: Option<KeyboardInput>,
  pub sway_right: Option<KeyboardInput>,
  pub sway_left: Option<KeyboardInput>,
  pub heave_up: Option<KeyboardInput>,
  pub heave_down: Option<KeyboardInput>,
  pub pitch_up: Option<KeyboardInput>,
  pub pitch_down: Option<KeyboardInput>,
  pub yaw_right: Option<KeyboardInput>,
  pub yaw_left: Option<KeyboardInput>,
  pub roll_left: Option<KeyboardInput>,
  pub roll_right: Option<KeyboardInput>,
  pub action1_positive: Option<KeyboardInput>,
  pub action1_negative: Option<KeyboardInput>,
  pub action2_positive: Option<KeyboardInput>,
  pub action2_negative: Option<KeyboardInput>,
  pub auto_stabilization: Option<KeyboardInput>,
  pub depth_hold: Option<KeyboardInput>,
  pub desired_depth_entry: Option<KeyboardInput>,
  pub desired_depth_increase: Option<KeyboardInput>,
  pub desired_depth_decrease: Option<KeyboardInput>,
  pub record: Option<KeyboardInput>,
  pub object_detection: Option<KeyboardInput>,
  // Field-level default: configs saved before photos existed keep it unbound
  // instead of taking P, which they may already use for the depth popup.
  #[serde(default)]
  pub take_photo: Option<KeyboardInput>,
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct GamepadBindings {
  pub surge_forward: Option<GamepadInput>,
  pub surge_backward: Option<GamepadInput>,
  pub sway_right: Option<GamepadInput>,
  pub sway_left: Option<GamepadInput>,
  pub heave_up: Option<GamepadInput>,
  pub heave_down: Option<GamepadInput>,
  pub pitch_up: Option<GamepadInput>,
  pub pitch_down: Option<GamepadInput>,
  pub yaw_right: Option<GamepadInput>,
  pub yaw_left: Option<GamepadInput>,
  pub roll_left: Option<GamepadInput>,
  pub roll_right: Option<GamepadInput>,
  pub action1_positive: Option<GamepadInput>,
  pub action1_negative: Option<GamepadInput>,
  pub action2_positive: Option<GamepadInput>,
  pub action2_negative: Option<GamepadInput>,
  pub auto_stabilization: Option<GamepadInput>,
  pub depth_hold: Option<GamepadInput>,
  pub desired_depth_entry: Option<GamepadInput>,
  pub desired_depth_increase: Option<GamepadInput>,
  pub desired_depth_decrease: Option<GamepadInput>,
  pub record: Option<GamepadInput>,
  pub object_detection: Option<GamepadInput>,
  pub take_photo: Option<GamepadInput>,
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase", default, deny_unknown_fields)]
pub struct CustomActionBinding {
  pub id: String,
  pub action_id: String,
  pub keyboard: Option<KeyboardInput>,
  pub gamepad: HashMap<String, Option<GamepadInput>>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UpdateCheckConfig {
  pub check_for_app_updates_on_startup: bool,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Config {
  pub app_version: String,
  pub video_directory: String,
  // Where photos from the ROV are saved. Defaulted so configs saved before
  // photos existed still load.
  #[serde(default = "default_photo_directory")]
  pub photo_directory: String,
  #[serde(flatten)]
  pub update_checks: UpdateCheckConfig,
  pub ip_address: String,
  pub webrtc_signaling_api_port: u16,
  pub webrtc_signaling_api_path: String,
  pub web_socket_port: u16,
  // Whether the Camera settings form computes bitrate automatically from the
  // selected resolution/framerate, or shows a manual slider. This is purely
  // an app-side UI preference (unlike the rest of the camera settings, which
  // live in the ROV config), so it's stored here instead. `serde(default)`
  // so a config saved before this field existed still loads instead of being
  // discarded wholesale.
  #[serde(default = "default_automatic_bitrate")]
  pub automatic_bitrate: bool,
  pub keyboard: KeyboardBindings,
  #[serde(default)]
  pub custom_actions: Vec<CustomActionBinding>,
  pub selected_gamepad_id: Option<String>,
  pub gamepad: HashMap<String, GamepadBindings>,
  #[serde(default)]
  pub detection: DetectionConfig,
  #[serde(default)]
  pub touch_controls: TouchControlsConfig,
  #[serde(default)]
  pub dismissed_compatibility_warnings: Vec<String>,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ExecutionProviderPreference {
  /// Use the platform's GPU backend when it loads, otherwise the CPU.
  #[default]
  Auto,
  Gpu,
  Cpu,
  Cuda,
  Migraphx,
  OpenVino,
}

/// Object detection settings. Models live in the app data directory and are
/// referenced by ID.
#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase", default, deny_unknown_fields)]
pub struct DetectionConfig {
  pub enabled: bool,
  pub model_id: Option<String>,
  pub execution_provider: ExecutionProviderPreference,
  pub confidence_threshold: f32,
  /// Class IDs to show for each model ID. A model without an entry shows every
  /// class.
  pub class_filters: HashMap<String, Vec<u32>>,
  pub show_labels: bool,
  pub show_track_ids: bool,
}

impl Default for DetectionConfig {
  fn default() -> Self {
    Self {
      enabled: false,
      model_id: None,
      execution_provider: ExecutionProviderPreference::Auto,
      confidence_threshold: 0.4,
      class_filters: HashMap::new(),
      show_labels: true,
      show_track_ids: false,
    }
  }
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum TouchControlsSize {
  Small,
  #[default]
  Medium,
  Large,
}

/// On-screen sticks on phones and tablets.
#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase", default, deny_unknown_fields)]
pub struct TouchControlsConfig {
  pub enabled: bool,
  /// The selected controller takes over while it is connected.
  pub hide_with_gamepad: bool,
  pub size: TouchControlsSize,
  /// Puts the move stick on the right and the turn stick on the left.
  pub swap_sides: bool,
}

impl Default for TouchControlsConfig {
  fn default() -> Self {
    Self {
      // A touch screen laptop is usually driven with a mouse, so sticks are
      // opt-in there.
      enabled: cfg!(any(target_os = "android", target_os = "ios")),
      hide_with_gamepad: true,
      size: TouchControlsSize::Medium,
      swap_sides: false,
    }
  }
}

fn default_automatic_bitrate() -> bool {
  true
}

fn default_video_directory() -> String {
  // On mobile this holds a folder token from the system picker; empty means
  // the platform default (Movies/Manafish on Android, the app's Files folder
  // on iOS).
  if cfg!(any(target_os = "android", target_os = "ios")) {
    String::new()
  } else if cfg!(target_os = "windows") {
    format!(
      "{}\\Videos\\Manafish",
      std::env::var("USERPROFILE").unwrap_or_else(|_| "C:\\Users\\Default".to_string())
    )
  } else if cfg!(target_os = "macos") {
    format!(
      "{}/Movies/Manafish",
      std::env::var("HOME").unwrap_or_else(|_| "/Users/default".to_string())
    )
  } else {
    format!(
      "{}/Videos/Manafish",
      std::env::var("HOME").unwrap_or_else(|_| "/home/user".to_string())
    )
  }
}

fn default_photo_directory() -> String {
  // As for videos: a picker token on mobile, where empty means the platform
  // default (Pictures/Manafish on Android, the app's Files folder on iOS).
  if cfg!(any(target_os = "android", target_os = "ios")) {
    String::new()
  } else if cfg!(target_os = "windows") {
    format!(
      "{}\\Pictures\\Manafish",
      std::env::var("USERPROFILE").unwrap_or_else(|_| "C:\\Users\\Default".to_string())
    )
  } else {
    format!(
      "{}/Pictures/Manafish",
      std::env::var("HOME").unwrap_or_else(|_| "/home/user".to_string())
    )
  }
}

fn default_keyboard_input(key: KeyboardKey) -> KeyboardInput {
  KeyboardInput {
    key,
    min_value: 0.0,
    max_value: 1.0,
  }
}

impl Default for KeyboardBindings {
  fn default() -> Self {
    Self {
      surge_forward: Some(default_keyboard_input(KeyboardKey::KeyW)),
      surge_backward: Some(default_keyboard_input(KeyboardKey::KeyS)),
      sway_right: Some(default_keyboard_input(KeyboardKey::KeyD)),
      sway_left: Some(default_keyboard_input(KeyboardKey::KeyA)),
      heave_up: Some(default_keyboard_input(KeyboardKey::Space)),
      heave_down: Some(default_keyboard_input(KeyboardKey::ShiftLeft)),
      pitch_up: Some(default_keyboard_input(KeyboardKey::KeyI)),
      pitch_down: Some(default_keyboard_input(KeyboardKey::KeyK)),
      yaw_right: Some(default_keyboard_input(KeyboardKey::KeyL)),
      yaw_left: Some(default_keyboard_input(KeyboardKey::KeyJ)),
      roll_left: Some(default_keyboard_input(KeyboardKey::KeyQ)),
      roll_right: Some(default_keyboard_input(KeyboardKey::KeyE)),
      action1_positive: Some(default_keyboard_input(KeyboardKey::Digit1)),
      action1_negative: Some(default_keyboard_input(KeyboardKey::Digit2)),
      action2_positive: Some(default_keyboard_input(KeyboardKey::Digit3)),
      action2_negative: Some(default_keyboard_input(KeyboardKey::Digit4)),
      auto_stabilization: Some(default_keyboard_input(KeyboardKey::KeyU)),
      depth_hold: Some(default_keyboard_input(KeyboardKey::KeyO)),
      desired_depth_entry: Some(default_keyboard_input(KeyboardKey::KeyT)),
      desired_depth_increase: Some(default_keyboard_input(KeyboardKey::ArrowUp)),
      desired_depth_decrease: Some(default_keyboard_input(KeyboardKey::ArrowDown)),
      record: Some(default_keyboard_input(KeyboardKey::KeyR)),
      object_detection: Some(default_keyboard_input(KeyboardKey::KeyV)),
      take_photo: Some(default_keyboard_input(KeyboardKey::KeyP)),
    }
  }
}

impl Default for Config {
  fn default() -> Self {
    Config {
      app_version: current_app_version(),
      video_directory: default_video_directory(),
      photo_directory: default_photo_directory(),
      update_checks: UpdateCheckConfig {
        check_for_app_updates_on_startup: true,
      },
      ip_address: "10.10.10.10".to_string(),
      webrtc_signaling_api_port: 1984,
      webrtc_signaling_api_path: "/api/webrtc?src=cam".to_string(),
      web_socket_port: 9000,
      automatic_bitrate: true,
      keyboard: KeyboardBindings::default(),
      custom_actions: Vec::new(),
      selected_gamepad_id: None,
      gamepad: HashMap::new(),
      detection: DetectionConfig::default(),
      touch_controls: TouchControlsConfig::default(),
      dismissed_compatibility_warnings: Vec::new(),
    }
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  /// # Panics
  /// Panics if a capability binding cannot survive a local save.
  #[test]
  fn capability_binding_round_trip_preserves_action_id() {
    let binding = serde_json::json!({"id": "binding", "actionId": "dispenser.dispense",
      "keyboard": null, "gamepad": {}});
    let parsed = serde_json::from_value::<CustomActionBinding>(binding.clone());
    assert!(parsed.is_ok(), "Capability binding rejected: {:?}", parsed.as_ref().err());
    let Ok(parsed) = parsed else {
      return;
    };
    assert_eq!(serde_json::to_value(parsed).ok(), Some(binding));
  }

  /// # Panics
  /// Panics if the two floating-point values are not equal within epsilon.
  fn assert_f32_eq(actual: f32, expected: f32) {
    assert!((actual - expected).abs() <= f32::EPSILON);
  }

  /// # Panics
  /// Panics if the binding is missing, has an unexpected key, or has
  /// unexpected range values.
  fn assert_keyboard_binding(
    binding: Option<&KeyboardInput>,
    matches_key: impl Fn(&KeyboardKey) -> bool,
  ) {
    assert!(binding.is_some());

    let Some(input) = binding else {
      return;
    };

    assert!(matches_key(&input.key));
    assert_f32_eq(input.min_value, 0.0);
    assert_f32_eq(input.max_value, 1.0);
  }

  /// # Panics
  /// Panics if any default config value differs from the expected defaults.
  #[test]
  fn config_default_has_expected_values() {
    let config = Config::default();

    assert_eq!(config.app_version, current_app_version());
    assert!(config.update_checks.check_for_app_updates_on_startup);
    assert_eq!(config.ip_address, "10.10.10.10");
    assert_eq!(config.webrtc_signaling_api_port, 1984);
    assert_eq!(config.webrtc_signaling_api_path, "/api/webrtc?src=cam");
    assert_eq!(config.web_socket_port, 9000);
    assert!(config.automatic_bitrate);
    assert!(config.custom_actions.is_empty());
    assert!(config.selected_gamepad_id.is_none());
    assert!(config.gamepad.is_empty());

    if cfg!(target_os = "windows") {
      assert!(config.video_directory.contains("Videos"));
      assert!(config.video_directory.contains("Manafish"));
    } else if cfg!(target_os = "macos") {
      assert!(config.video_directory.contains("/Movies/Manafish"));
    } else {
      assert!(config.video_directory.contains("/Videos/Manafish"));
    }

    assert_keyboard_binding(config.keyboard.surge_forward.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyW)
    });
    assert_keyboard_binding(config.keyboard.surge_backward.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyS)
    });
    assert_keyboard_binding(config.keyboard.sway_right.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyD)
    });
    assert_keyboard_binding(config.keyboard.sway_left.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyA)
    });
    assert_keyboard_binding(config.keyboard.heave_up.as_ref(), |key| {
      matches!(key, KeyboardKey::Space)
    });
    assert_keyboard_binding(config.keyboard.heave_down.as_ref(), |key| {
      matches!(key, KeyboardKey::ShiftLeft)
    });
    assert_keyboard_binding(config.keyboard.pitch_up.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyI)
    });
    assert_keyboard_binding(config.keyboard.pitch_down.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyK)
    });
    assert_keyboard_binding(config.keyboard.yaw_right.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyL)
    });
    assert_keyboard_binding(config.keyboard.yaw_left.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyJ)
    });
    assert_keyboard_binding(config.keyboard.roll_left.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyQ)
    });
    assert_keyboard_binding(config.keyboard.roll_right.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyE)
    });
    assert_keyboard_binding(config.keyboard.action1_positive.as_ref(), |key| {
      matches!(key, KeyboardKey::Digit1)
    });
    assert_keyboard_binding(config.keyboard.action1_negative.as_ref(), |key| {
      matches!(key, KeyboardKey::Digit2)
    });
    assert_keyboard_binding(config.keyboard.action2_positive.as_ref(), |key| {
      matches!(key, KeyboardKey::Digit3)
    });
    assert_keyboard_binding(config.keyboard.action2_negative.as_ref(), |key| {
      matches!(key, KeyboardKey::Digit4)
    });
    assert_keyboard_binding(config.keyboard.auto_stabilization.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyU)
    });
    assert_keyboard_binding(config.keyboard.depth_hold.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyO)
    });
    assert_keyboard_binding(config.keyboard.desired_depth_entry.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyT)
    });
    assert_keyboard_binding(config.keyboard.desired_depth_increase.as_ref(), |key| {
      matches!(key, KeyboardKey::ArrowUp)
    });
    assert_keyboard_binding(config.keyboard.desired_depth_decrease.as_ref(), |key| {
      matches!(key, KeyboardKey::ArrowDown)
    });
    assert_keyboard_binding(config.keyboard.record.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyR)
    });
    assert_keyboard_binding(config.keyboard.take_photo.as_ref(), |key| {
      matches!(key, KeyboardKey::KeyP)
    });
    assert!(config.photo_directory.contains("Pictures"));
    assert!(config.photo_directory.contains("Manafish"));
  }

  /// # Panics
  /// Panics if a config saved before photos existed gains a photo key, which
  /// could clash with P already bound to the desired depth popup.
  #[test]
  fn configs_saved_before_photos_load_with_photo_key_unbound() {
    let mut raw = serde_json::to_value(Config::default()).unwrap_or_default();
    let Some(keyboard) = raw.get_mut("keyboard").and_then(serde_json::Value::as_object_mut) else {
      panic!("serialized config has keyboard bindings");
    };
    let _ = keyboard.remove("takePhoto");
    let Some(object) = raw.as_object_mut() else {
      panic!("serialized config is an object");
    };
    let _ = object.remove("photoDirectory");

    let config = serde_json::from_value::<Config>(raw);
    assert!(
      config.is_ok(),
      "old config failed to load: {:?}",
      config.err().map(|e| e.to_string())
    );
    let Ok(config) = config else {
      return;
    };
    assert!(config.keyboard.take_photo.is_none());
    assert!(config.photo_directory.contains("Manafish"));
  }

  /// # Panics
  /// Panics if any default gamepad binding is set.
  #[test]
  fn gamepad_bindings_default_has_all_fields_unset() {
    let bindings = GamepadBindings::default();

    assert!(bindings.surge_forward.is_none());
    assert!(bindings.surge_backward.is_none());
    assert!(bindings.sway_right.is_none());
    assert!(bindings.sway_left.is_none());
    assert!(bindings.heave_up.is_none());
    assert!(bindings.heave_down.is_none());
    assert!(bindings.pitch_up.is_none());
    assert!(bindings.pitch_down.is_none());
    assert!(bindings.yaw_right.is_none());
    assert!(bindings.yaw_left.is_none());
    assert!(bindings.roll_left.is_none());
    assert!(bindings.roll_right.is_none());
    assert!(bindings.action1_positive.is_none());
    assert!(bindings.action1_negative.is_none());
    assert!(bindings.action2_positive.is_none());
    assert!(bindings.action2_negative.is_none());
    assert!(bindings.auto_stabilization.is_none());
    assert!(bindings.depth_hold.is_none());
    assert!(bindings.desired_depth_entry.is_none());
    assert!(bindings.desired_depth_increase.is_none());
    assert!(bindings.desired_depth_decrease.is_none());
    assert!(bindings.record.is_none());
    assert!(bindings.take_photo.is_none());
  }

  /// # Panics
  /// Panics if serialization or deserialization fails, or if JSON field names
  /// do not match the expected serde output.
  #[test]
  fn config_serialization_round_trip_preserves_fields() {
    let config = Config::default();

    let serialized = serde_json::to_value(&config);
    assert!(serialized.is_ok(), "Config serialization failed: {serialized:?}");
    let Ok(serialized) = serialized else {
      return;
    };

    assert!(serialized.get("appVersion").is_some());
    assert!(serialized.get("videoDirectory").is_some());
    assert!(serialized.get("photoDirectory").is_some());
    assert!(serialized.get("app_version").is_none());
    assert!(serialized.get("video_directory").is_none());

    let deserialized = serde_json::from_value::<Config>(serialized.clone());
    assert!(deserialized.is_ok());
    let Ok(deserialized) = deserialized else {
      return;
    };

    let reserialized = serde_json::to_value(&deserialized);
    assert!(reserialized.is_ok(), "Config reserialization failed: {reserialized:?}");
    let Ok(reserialized) = reserialized else {
      return;
    };

    assert_eq!(serialized, reserialized);
  }

  /// # Panics
  /// Panics if unknown config fields are accepted during deserialization.
  #[test]
  fn config_deserialization_rejects_unknown_fields() {
    let serialized = serde_json::to_value(Config::default());
    assert!(serialized.is_ok(), "Config serialization failed: {serialized:?}");
    let Ok(mut serialized) = serialized else {
      return;
    };

    let object = serialized.as_object_mut();
    assert!(object.is_some());
    let Some(object) = object else {
      return;
    };
    let _ = object.insert("unexpectedField".to_string(), serde_json::json!(true));

    let deserialized = serde_json::from_value::<Config>(serialized);
    assert!(deserialized.is_err());
  }

  /// # Panics
  /// Panics if a config saved before `automaticBitrate` existed fails to
  /// deserialize, or doesn't fall back to `true`.
  #[test]
  fn config_deserialization_defaults_automatic_bitrate_when_missing() {
    let serialized = serde_json::to_value(Config::default());
    assert!(serialized.is_ok(), "Config serialization failed: {serialized:?}");
    let Ok(mut serialized) = serialized else {
      return;
    };

    let object = serialized.as_object_mut();
    assert!(object.is_some());
    let Some(object) = object else {
      return;
    };
    let _ = object.remove("automaticBitrate");

    let deserialized = serde_json::from_value::<Config>(serialized);
    assert!(deserialized.is_ok());
    let Ok(deserialized) = deserialized else {
      return;
    };

    assert!(deserialized.automatic_bitrate);
  }

  /// # Errors
  /// Returns serialization errors when constructing or loading the old config.
  ///
  /// # Panics
  /// Panics if detection defaults or bindings are not backwards compatible.
  #[test]
  fn configs_without_detection_settings_keep_default_bindings()
  -> Result<(), Box<dyn std::error::Error>> {
    let mut serialized = serde_json::to_value(Config::default())?;
    if let Some(object) = serialized.as_object_mut() {
      object.remove("detection");
    }
    if let Some(keyboard) = serialized["keyboard"].as_object_mut() {
      keyboard.remove("objectDetection");
    }
    serialized["gamepad"] = serde_json::json!({"old-controller": {}});
    let config: Config = serde_json::from_value(serialized)?;
    assert!(!config.detection.enabled);
    assert!(config.detection.model_id.is_none());
    assert!(matches!(
      config.keyboard.object_detection.map(|input| input.key),
      Some(KeyboardKey::KeyV)
    ));
    assert!(config.gamepad["old-controller"].object_detection.is_none());
    Ok(())
  }

  /// # Errors
  /// Returns serialization errors when constructing or loading the old config.
  ///
  /// # Panics
  /// Panics if a config saved before touch settings existed does not get the
  /// platform's touch defaults.
  #[test]
  fn configs_without_touch_settings_get_platform_defaults() -> Result<(), Box<dyn std::error::Error>>
  {
    let mut serialized = serde_json::to_value(Config::default())?;
    if let Some(object) = serialized.as_object_mut() {
      object.remove("touchControls");
    }
    let config: Config = serde_json::from_value(serialized)?;
    assert_eq!(
      config.touch_controls.enabled,
      cfg!(any(target_os = "android", target_os = "ios"))
    );
    assert!(config.touch_controls.hide_with_gamepad);
    assert_eq!(config.touch_controls.size, TouchControlsSize::Medium);
    assert!(!config.touch_controls.swap_sides);
    Ok(())
  }
}
