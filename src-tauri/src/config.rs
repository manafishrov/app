use std::fs;
use std::path::PathBuf;

use semver::Version;
use tokio::sync::mpsc::Sender;

use crate::models::config::{
  Config, DEFAULT_OVERLAY_LAYOUT_ID, OverlayConfig, OverlayWidgetType, default_overlay_widgets,
  full_overlay_layout,
};
use crate::models::toast::ToastContent;
use crate::toast::{toast_success, toast_warn};
use crate::version::current_app_version;
use crate::{log_error, log_warn};

pub struct ConfigSendChannelState {
  pub tx: Sender<Config>,
}

#[cfg(mobile)]
static MOBILE_CONFIG_DIR: std::sync::OnceLock<PathBuf> = std::sync::OnceLock::new();

/// Mobile apps have no home config directory, so the sandboxed app config
/// directory is resolved once the app starts.
#[cfg(mobile)]
pub fn init_config_dir(app: &tauri::AppHandle) {
  use tauri::Manager;

  match app.path().app_config_dir() {
    Ok(dir) => {
      let _ = MOBILE_CONFIG_DIR.set(dir);
    },
    Err(error) => log_error!("Failed to resolve the config directory: {error}"),
  }
}

#[cfg(desktop)]
pub fn get_config_path() -> Option<PathBuf> {
  dirs::config_dir().map(|base_dir| base_dir.join("manafish").join("config.json"))
}

#[cfg(mobile)]
pub fn get_config_path() -> Option<PathBuf> {
  MOBILE_CONFIG_DIR.get().map(|dir| dir.join("config.json"))
}

fn stored_version_is_newer(stored: &str, current: &str) -> bool {
  match (Version::parse(stored), Version::parse(current)) {
    (Ok(stored), Ok(current)) => stored > current,
    _ => false,
  }
}

/// Drop top-level keys this build doesn't recognise (against a serialized
/// default `Config`), so a config from a newer version still loads after a
/// downgrade instead of failing `deny_unknown_fields`.
fn strip_unknown_fields(raw: &mut serde_json::Value) {
  let Ok(serde_json::Value::Object(defaults)) = serde_json::to_value(Config::default()) else {
    return;
  };
  if let Some(object) = raw.as_object_mut() {
    object.retain(|key, _| defaults.contains_key(key));
  }
}

/// Turn the old fixed-overlay settings (`overlayScale`, `attitudeIndicator`,
/// `workIndicator`, `thrusterRpmOverlay`) into a grid layout that reproduces
/// what the user was already seeing.
///
/// The old scale is intentionally dropped: overlay size is now derived from the
/// camera size instead of being configured.
fn migrate_overlay(object: &mut serde_json::Map<String, serde_json::Value>) {
  let had_legacy_keys = object.contains_key("overlayScale")
    || object.contains_key("attitudeIndicator")
    || object.contains_key("workIndicator")
    || object.contains_key("thrusterRpmOverlay");

  let attitude_indicator = object
    .remove("attitudeIndicator")
    .and_then(|value| value.as_str().map(str::to_string));
  let work_indicator = object.remove("workIndicator").and_then(|value| value.as_bool());
  let thruster_rpm_overlay = object.remove("thrusterRpmOverlay").and_then(|value| value.as_bool());
  object.remove("overlayScale");

  // A config that already has a layout keeps it; only pre-grid configs are
  // converted, and only once.
  if object.contains_key("overlay") || !had_legacy_keys {
    return;
  }

  let attitude_type = match attitude_indicator.as_deref() {
    Some("model3D") => Some(OverlayWidgetType::AttitudeModel3D),
    Some("classic") => Some(OverlayWidgetType::AttitudeClassic),
    Some("disabled") => None,
    // Missing or "scientific": the old default.
    _ => Some(OverlayWidgetType::AttitudeScientific),
  };

  let mut widgets = default_overlay_widgets();

  widgets.retain(|widget| match widget.widget_type {
    OverlayWidgetType::AttitudeScientific => attitude_type.is_some(),
    // The RPM overlay used to be off by default and opt-in.
    OverlayWidgetType::ThrusterRpm1
    | OverlayWidgetType::ThrusterRpm2
    | OverlayWidgetType::ThrusterRpm3
    | OverlayWidgetType::ThrusterRpm4
    | OverlayWidgetType::ThrusterRpm5
    | OverlayWidgetType::ThrusterRpm6
    | OverlayWidgetType::ThrusterRpm7
    | OverlayWidgetType::ThrusterRpm8 => thruster_rpm_overlay.unwrap_or(false),
    OverlayWidgetType::WorkIndicator => work_indicator.unwrap_or(false),
    _ => true,
  });

  for widget in &mut widgets {
    if widget.widget_type != OverlayWidgetType::AttitudeScientific {
      continue;
    }
    if let Some(attitude_type) = attitude_type {
      widget.widget_type = attitude_type;
    }
  }

  // An upgrading operator keeps the full instrument set they already saw.
  let overlay = OverlayConfig {
    active_layout_id: DEFAULT_OVERLAY_LAYOUT_ID.to_string(),
    layouts: vec![full_overlay_layout(widgets)],
  };

  if let Ok(value) = serde_json::to_value(overlay) {
    object.insert("overlay".to_string(), value);
  }
}

/// Drop bindings for the removed module-based custom actions, which only named a
/// Python module, and the trigger setting the ROV now owns per action.
fn migrate_custom_action_bindings(object: &mut serde_json::Map<String, serde_json::Value>) {
  let Some(serde_json::Value::Array(bindings)) = object.get_mut("customActions") else {
    return;
  };
  bindings.retain_mut(|binding| {
    let Some(binding) = binding.as_object_mut() else {
      return false;
    };
    binding.remove("module");
    binding.remove("trigger");
    binding
      .get("actionId")
      .and_then(serde_json::Value::as_str)
      .is_some_and(|id| !id.is_empty())
  });
}

/// Upgrade stable settings directly, without intermediate release-candidate layouts.
fn apply_migrations(mut raw: serde_json::Value) -> serde_json::Value {
  if let Some(object) = raw.as_object_mut() {
    // This update-key cleanup already shipped before v1.0.18.
    if let Some(value) = object.remove("checkForUpdatesOnStartup") {
      object.insert("checkForAppUpdatesOnStartup".to_string(), value);
    }
    object.remove("checkForFirmwareUpdatesOnConnect");
    migrate_overlay(object);
    migrate_custom_action_bindings(object);
  }
  raw
}

fn show_config_parse_failed_toast() {
  toast_warn(
    None,
    ToastContent {
      message: None,
      description: None,
      message_key: "toasts_app_config_parse_failed_using_default".to_string(),
      message_args: None,
      description_key: None,
      description_args: None,
    },
    None,
  );
}

fn persist_default_config(config_path: &PathBuf, config: &Config) {
  if let Some(parent) = config_path.parent() {
    let _ = fs::create_dir_all(parent);
  }

  if let Ok(serialized) = serde_json::to_string(config) {
    let _ = fs::write(config_path, serialized);
  }
}

fn fallback_to_default_config(config_path: &PathBuf, remove_existing: bool) -> Config {
  if remove_existing {
    let _ = fs::remove_file(config_path);
  }

  show_config_parse_failed_toast();
  let default_config = Config::default();
  persist_default_config(config_path, &default_config);
  default_config
}

pub fn get_config_from_file() -> Config {
  let Some(config_path) = get_config_path() else {
    log_warn!("Failed to get config directory. Using default config.");
    return Config::default();
  };

  let content = match fs::read_to_string(&config_path) {
    Ok(c) => c,
    Err(e) => {
      log_warn!("Failed to read config: {}. Using default config.", e);
      return fallback_to_default_config(&config_path, false);
    },
  };

  let mut raw: serde_json::Value = match serde_json::from_str(&content) {
    Ok(v) => v,
    Err(e) => {
      log_warn!("Failed to parse config: {}. Using default config.", e);
      return fallback_to_default_config(&config_path, true);
    },
  };

  let stored_version = raw.get("appVersion").and_then(|v| v.as_str()).unwrap_or("0.0.0");

  let current_version = current_app_version();

  if stored_version_is_newer(stored_version, &current_version) {
    // Downgrade: keep what this build understands, drop newer-only fields.
    log_warn!(
      "Config was written by a newer app version ({stored_version} > {current_version}). \
       Dropping unrecognised fields."
    );
    strip_unknown_fields(&mut raw);
  }

  raw = apply_migrations(raw);

  raw["appVersion"] = current_version.into();

  match serde_json::from_value(raw) {
    Ok(config) => config,
    Err(e) => {
      log_warn!("Failed to parse migrated config: {}. Using default config.", e);
      Config::default()
    },
  }
}

/// # Errors
/// Returns an error if the config directory cannot be found, the config file
/// cannot be written, or the updated config cannot be sent to the websocket
/// client task.
pub async fn set_config_to_file(
  state: &ConfigSendChannelState,
  payload: Config,
) -> Result<(), String> {
  let payload = persist_config(payload)?;
  state.tx.send(payload).await.map_err(|e| e.to_string())?;

  toast_success(
    None,
    ToastContent {
      message: None,
      description: None,
      message_key: "toasts_app_config_set_success".to_string(),
      message_args: None,
      description_key: None,
      description_args: None,
    },
    None,
  );

  Ok(())
}

/// Persist a future connection target without notifying the active WebSocket task.
///
/// # Errors
/// Returns an error if the config directory cannot be found or written.
pub fn stage_config_to_file(payload: Config) -> Result<(), String> {
  persist_config(payload).map(|_| ())
}

/// # Errors
/// Returns an error if the config path cannot be created, serialized, or written.
fn persist_config(mut payload: Config) -> Result<Config, String> {
  let Some(config_path) = get_config_path() else {
    log_error!("Failed to get config directory. Could not save config file.");
    return Err("Failed to get config directory.".to_string());
  };

  if let Some(parent) = config_path.parent() {
    fs::create_dir_all(parent).map_err(|e| e.to_string())?;
  }

  payload.app_version = current_app_version();

  let content = serde_json::to_string(&payload).map_err(|e| e.to_string())?;
  fs::write(&config_path, &content).map_err(|e| e.to_string())?;
  Ok(payload)
}

#[cfg(test)]
mod tests {
  // Assertions and propagated fixture errors are the purpose of these tests.
  #![allow(clippy::missing_panics_doc, clippy::missing_errors_doc)]
  use super::*;
  use crate::models::config::default_overlay_config;
  use serde_json::json;

  fn sample_raw_config() -> Result<serde_json::Value, Box<dyn std::error::Error>> {
    // All persisted fields from v1.0.18, acc7c338f2dfb1d620b0086c1d4123ce0f45aa9e:
    // src-tauri/src/models/config.rs, with non-default operator preferences.
    Ok(serde_json::from_str(include_str!("fixtures/config-v1.0.18.json"))?)
  }

  /// # Panics
  /// Panics if the stored-vs-current version comparison does not match the
  /// expected result for any case.
  #[test]
  fn stored_version_is_newer_detects_downgrades() {
    let cases = [
      // (stored, current, stored_is_newer)
      ("1.0.0", "1.0.0", false),
      ("2.0.0", "1.0.0", true),
      ("1.0.0", "2.0.0", false),
      ("1.1.0", "1.0.0", true),
      ("1.0.1", "1.0.0", true),
      ("0.9.9", "1.0.0", false),
      // A prerelease is older than its stable, so it never looks newer.
      ("1.0.13-rc.1", "1.0.13", false),
      ("1.0.13", "1.0.13-rc.1", true),
      // Unparseable stored versions must never trigger a config reset.
      ("", "1.0.0", false),
      ("abc.def.ghi", "1.0.0", false),
      ("1.0", "1.0.0", false),
    ];

    for (stored, current, expected) in cases {
      assert_eq!(
        stored_version_is_newer(stored, current),
        expected,
        "stored={stored} current={current}"
      );
    }
  }

  #[test]
  fn stable_upgrade_preserves_all_retained_settings_and_adds_detection_defaults()
  -> Result<(), Box<dyn std::error::Error>> {
    let stable = sample_raw_config()?;
    let upgraded = apply_migrations(stable.clone());
    let config: Config = serde_json::from_value(upgraded.clone())?;
    let saved = serde_json::to_value(config)?;
    for (key, value) in stable.as_object().ok_or("stable object")? {
      if matches!(
        key.as_str(),
        "overlayScale"
          | "attitudeIndicator"
          | "workIndicator"
          | "thrusterRpmOverlay"
          | "customActions"
      ) {
        continue;
      }
      if key == "keyboard" || key == "gamepad" {
        continue;
      }
      assert_eq!(&saved[key], value, "retained stable setting {key}");
    }
    assert_eq!(saved["customActions"], json!([]));
    let mut expected_keyboard = stable["keyboard"].clone();
    expected_keyboard["objectDetection"] = json!({"key": "KeyV", "minValue": 0.0, "maxValue": 1.0});
    assert_eq!(saved["keyboard"], expected_keyboard);
    let mut expected_gamepad = stable["gamepad"].clone();
    expected_gamepad["dive-controller"]["objectDetection"] = json!(null);
    assert_eq!(saved["gamepad"], expected_gamepad);
    assert_eq!(
      saved["detection"],
      serde_json::to_value(crate::models::config::DetectionConfig::default())?
    );
    assert_eq!(apply_migrations(upgraded.clone()), upgraded);
    Ok(())
  }

  #[test]
  fn stable_overlay_preferences_migrate_directly_to_current_widgets()
  -> Result<(), Box<dyn std::error::Error>> {
    for (style, expected) in [
      ("scientific", Some(OverlayWidgetType::AttitudeScientific)),
      ("model3D", Some(OverlayWidgetType::AttitudeModel3D)),
      ("classic", Some(OverlayWidgetType::AttitudeClassic)),
      ("disabled", None),
    ] {
      for work in [false, true] {
        for rpm in [false, true] {
          let mut raw = sample_raw_config()?;
          raw["attitudeIndicator"] = json!(style);
          raw["workIndicator"] = json!(work);
          raw["thrusterRpmOverlay"] = json!(rpm);
          let config: Config = serde_json::from_value(apply_migrations(raw))?;
          let widgets = &config.overlay.layouts[0].widgets;
          assert_eq!(
            widgets
              .iter()
              .filter(|widget| matches!(
                widget.widget_type,
                OverlayWidgetType::AttitudeScientific
                  | OverlayWidgetType::AttitudeModel3D
                  | OverlayWidgetType::AttitudeClassic
              ))
              .count(),
            usize::from(expected.is_some())
          );
          if let Some(expected) = expected {
            assert!(widgets.iter().any(|widget| widget.widget_type == expected));
          }
          assert_eq!(
            widgets
              .iter()
              .any(|widget| widget.widget_type == OverlayWidgetType::WorkIndicator),
            work
          );
          assert_eq!(
            widgets.iter().filter(|widget| widget.id.starts_with("thruster-rpm-")).count(),
            if rpm { 8 } else { 0 }
          );
        }
      }
    }
    Ok(())
  }

  /// # Panics
  /// Panics if the legacy overlay settings are not converted into an
  /// equivalent grid layout.
  #[test]
  fn apply_migrations_converts_legacy_overlay_settings() -> Result<(), Box<dyn std::error::Error>> {
    let mut raw = sample_raw_config()?;
    let object = raw.as_object_mut().ok_or("config is an object")?;
    object.insert("attitudeIndicator".to_string(), json!("classic"));
    object.insert("workIndicator".to_string(), json!(true));
    object.insert("thrusterRpmOverlay".to_string(), json!(false));

    let result = apply_migrations(raw);

    // The retired settings are gone.
    assert!(result.get("overlayScale").is_none());
    assert!(result.get("attitudeIndicator").is_none());
    assert!(result.get("workIndicator").is_none());
    assert!(result.get("thrusterRpmOverlay").is_none());

    let overlay = result.get("overlay").ok_or("overlay was created")?;
    // An upgrading operator stays on a single full layout, not the compact preset.
    assert_eq!(overlay.get("activeLayoutId"), Some(&json!(DEFAULT_OVERLAY_LAYOUT_ID)));
    assert_eq!(
      overlay.get("layouts").and_then(serde_json::Value::as_array).map(Vec::len),
      Some(1)
    );
    let layout = overlay
      .get("layouts")
      .and_then(|layouts| layouts.get(0))
      .ok_or("a layout exists")?;
    let widgets = layout
      .get("widgets")
      .and_then(serde_json::Value::as_array)
      .ok_or("layout has widgets")?;

    let types: Vec<&str> = widgets
      .iter()
      .filter_map(|widget| widget.get("type").and_then(serde_json::Value::as_str))
      .collect();

    // The chosen attitude style became the placed widget...
    assert!(types.contains(&"attitudeClassic"));
    assert!(!types.contains(&"attitudeScientific"));
    // ...the disabled RPM overlay is simply not placed...
    assert!(!types.iter().any(|name| name.starts_with("thrusterRpm")));
    // ...and everything that was always on is still there.
    assert!(types.contains(&"connectionStatus"));
    assert!(types.contains(&"batteryLevel"));

    // Work is a standalone widget, with no legacy glow left to split again.
    assert_eq!(types.iter().filter(|name| **name == "workIndicator").count(), 1);
    let attitude = widgets
      .iter()
      .find(|widget| widget.get("type") == Some(&json!("attitudeClassic")))
      .ok_or("attitude widget exists")?;
    assert_eq!(attitude.get("options").and_then(|o| o.get("workIndicator")), None);

    // The migrated config round-trips through the strict `Config` type.
    let mut migrated = result;
    migrated["appVersion"] = json!(current_app_version());
    assert!(serde_json::from_value::<Config>(migrated).is_ok());
    Ok(())
  }

  /// # Panics
  /// Panics if module-based bindings survive or capability bindings lose inputs.
  #[test]
  fn apply_migrations_removes_module_custom_action_bindings()
  -> Result<(), Box<dyn std::error::Error>> {
    let mut raw = sample_raw_config()?;
    raw["customActions"] = json!([
      {"id": "legacy", "module": "example_action", "trigger": "tap",
        "keyboard": {"key": "KeyE", "minValue": 0, "maxValue": 1}, "gamepad": {}},
      {"id": "binding", "actionId": "water_sensor.toggle_monitoring", "module": "",
        "trigger": "hold", "keyboard": null, "gamepad": {}},
    ]);

    let mut migrated = apply_migrations(raw);

    assert_eq!(
      migrated["customActions"],
      json!([{"id": "binding", "actionId": "water_sensor.toggle_monitoring",
        "keyboard": null, "gamepad": {}}])
    );
    migrated["appVersion"] = json!(current_app_version());
    assert!(serde_json::from_value::<Config>(migrated).is_ok());
    Ok(())
  }

  #[test]
  fn migration_keeps_work_disabled_and_splits_enabled_rpms()
  -> Result<(), Box<dyn std::error::Error>> {
    let mut raw = sample_raw_config()?;
    raw["workIndicator"] = json!(false);
    raw["thrusterRpmOverlay"] = json!(true);
    let config: Config = serde_json::from_value(apply_migrations(raw))?;
    let widgets = &config.overlay.layouts[0].widgets;
    assert!(
      !widgets
        .iter()
        .any(|widget| widget.widget_type == OverlayWidgetType::WorkIndicator)
    );
    assert_eq!(
      widgets.iter().filter(|widget| widget.id.starts_with("thruster-rpm-")).count(),
      8
    );
    Ok(())
  }

  /// # Panics
  /// Panics if a config that already has a layout gets it overwritten.
  #[test]
  fn apply_migrations_keeps_an_existing_overlay_layout() -> Result<(), Box<dyn std::error::Error>> {
    let mut raw = sample_raw_config()?;
    let object = raw.as_object_mut().ok_or("config is an object")?;
    object.insert("overlay".to_string(), serde_json::to_value(default_overlay_config())?);
    object.insert("attitudeIndicator".to_string(), json!("disabled"));

    let result = apply_migrations(raw);

    let widgets = result
      .get("overlay")
      .and_then(|overlay| overlay.get("layouts"))
      .and_then(|layouts| layouts.get(0))
      .and_then(|layout| layout.get("widgets"))
      .and_then(serde_json::Value::as_array)
      .ok_or("layout has widgets")?;

    // "disabled" did not strip the attitude widget from the stored layout.
    assert!(
      widgets
        .iter()
        .any(|widget| widget.get("type") == Some(&json!("attitudeScientific")))
    );
    Ok(())
  }

  /// A saved overlay from before the Piloting preset keeps its active layout,
  /// ids, names and options; the preset is only added when the operator picks it.
  #[test]
  fn saved_overlay_survives_load_without_the_piloting_preset()
  -> Result<(), Box<dyn std::error::Error>> {
    let saved = json!({
      "activeLayoutId": "default",
      "layouts": [{
        "id": "default", "name": "Default", "columns": 64, "rows": 48,
        "widgets": [{"id": "depth", "type": "currentDepth", "column": 20, "row": 20,
          "columnSpan": 10, "rowSpan": 2, "anchor": "center", "options": {"label": "Mine"}}]
      }, {
        "id": "dive", "name": "A very long layout name for the night dive", "columns": 64,
        "rows": 48, "widgets": []
      }]
    });
    let mut raw = sample_raw_config()?;
    raw["overlay"] = saved.clone();
    raw["appVersion"] = json!(current_app_version());
    let config: Config = serde_json::from_value(apply_migrations(raw))?;
    assert_eq!(serde_json::to_value(config)?["overlay"], saved);
    Ok(())
  }

  /// # Panics
  /// Panics if stripping removes a recognised field, keeps an unknown field, or
  /// leaves a config that no longer deserializes.
  #[test]
  fn strip_unknown_fields_drops_only_unrecognised_keys() -> Result<(), Box<dyn std::error::Error>> {
    // A config written by a newer app version: a valid default plus an extra
    // field this build doesn't know about.
    let mut raw = serde_json::to_value(Config::default())?;
    raw
      .as_object_mut()
      .ok_or("config is an object")?
      .insert("newFutureField".to_string(), json!({ "anything": 42 }));

    strip_unknown_fields(&mut raw);

    let object = raw.as_object().ok_or("still an object")?;
    // The unknown field is gone...
    assert!(!object.contains_key("newFutureField"));
    // ...while recognised fields (including a flattened one) remain.
    assert!(object.contains_key("appVersion"));
    assert!(object.contains_key("overlay"));
    // A flattened field still survives.
    assert!(object.contains_key("checkForAppUpdatesOnStartup"));
    assert!(object.contains_key("ipAddress"));

    // The stripped config still deserializes despite `deny_unknown_fields`.
    assert!(
      serde_json::from_value::<Config>(raw).is_ok(),
      "stripped config should deserialize"
    );
    Ok(())
  }
}
