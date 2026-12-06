import * as m from '@/paraglide/messages';
import { isUpdaterEnabled } from '@/tauri/updater';

import { onPage } from '../settingEntry';

export const GENERAL = onPage('/settings', [
  {
    id: 'general.appVersion',
    label: m.general_settings_app_version_title,
    terms: [m.common_check_for_updates, m.general_settings_app_update_button, m.app_versions_show],
    section: true,
  },
  {
    id: 'general.videoDirectory',
    label: m.general_settings_video_directory_title,
    description: m.general_settings_video_directory_description,
  },
  {
    id: 'general.photoDirectory',
    label: m.general_settings_photo_directory_title,
    description: m.general_settings_photo_directory_description,
  },
  {
    id: 'general.checkForAppUpdates',
    label: m.general_settings_check_for_app_updates_title,
    description: m.general_settings_check_for_app_updates_description,
    available: isUpdaterEnabled,
  },
]);

export const APPEARANCE = onPage('/settings/appearance', [
  {
    id: 'appearance.colorScheme',
    label: m.theme_color_scheme_title,
    terms: [m.theme_mode_system_label, m.theme_mode_light_label, m.theme_mode_dark_label],
    section: true,
  },
  {
    id: 'appearance.theme',
    label: m.theme_library_title,
    description: m.theme_library_description,
    terms: [m.theme_create, m.theme_import],
    section: true,
  },
]);

export const APP_CONNECTION = onPage('/settings/app-connection', [
  {
    id: 'appConnection.ipAddress',
    label: m.app_connection_ip_address_label,
    description: m.app_connection_ip_address_description,
  },
  {
    id: 'appConnection.webrtcSignalingApiPort',
    label: m.app_connection_webrtc_signaling_api_port_label,
    description: m.app_connection_webrtc_signaling_api_port_description,
  },
  {
    id: 'appConnection.webrtcSignalingApiPath',
    label: m.app_connection_webrtc_signaling_api_path_label,
    description: m.app_connection_webrtc_signaling_api_path_description,
  },
  {
    id: 'appConnection.webSocketPort',
    label: m.app_connection_web_socket_port_label,
    description: m.app_connection_web_socket_port_description,
  },
]);

export const DETECTION = onPage('/settings/detection', [
  {
    id: 'detection.enabled',
    label: m.detection_enabled_title,
    description: m.detection_enabled_description,
  },
  {
    id: 'detection.model',
    label: m.detection_model_title,
    description: m.detection_model_description,
  },
  {
    id: 'detection.confidence',
    label: m.detection_confidence_title,
    description: m.detection_confidence_description,
  },
  {
    id: 'detection.hardware',
    label: m.detection_hardware_title,
    description: m.detection_hardware_description,
  },
  {
    id: 'detection.showLabels',
    label: m.detection_show_labels_title,
    description: m.detection_show_labels_description,
  },
  {
    id: 'detection.showTrackIds',
    label: m.detection_show_track_ids_title,
    description: m.detection_show_track_ids_description,
  },
  {
    id: 'detection.status',
    label: m.detection_status_title,
    terms: [
      m.detection_status_state,
      m.detection_status_hardware,
      m.detection_status_rate,
      m.detection_status_inference_time,
      m.detection_status_delay,
    ],
    section: true,
  },
  {
    id: 'detection.models',
    label: m.detection_models_title,
    description: m.detection_models_description,
    terms: [m.detection_import_button, m.detection_download_model_button],
    section: true,
  },
  {
    id: 'detection.catalog',
    label: m.detection_catalog_title,
    description: m.detection_catalog_description,
    section: true,
    fallback: 'detection.models',
  },
  {
    id: 'detection.classes',
    label: m.detection_classes_title,
    description: m.detection_classes_description,
    section: true,
    fallback: 'detection.model',
  },
]);

export const SD_CARD = onPage('/settings/sd-card', [
  { id: 'sdCard.firmware', label: m.sd_flash_step_firmware, section: true },
  { id: 'sdCard.drive', label: m.sd_flash_step_sd_card, section: true },
  { id: 'sdCard.flash', label: m.sd_flash_step_flash, section: true },
]);
