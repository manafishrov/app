import * as m from '@/paraglide/messages';

import { onPage } from '../settingEntry';

const stream = m.camera_settings_stream_title;
const image = m.camera_settings_image_title;

export const CAMERA = onPage('/settings/rov/camera', [
  {
    id: 'camera.stream',
    label: stream,
    description: m.camera_settings_stream_description,
    section: true,
  },
  {
    id: 'camera.resolution',
    label: m.camera_settings_resolution_title,
    description: m.camera_settings_resolution_description,
    group: stream,
  },
  {
    id: 'camera.cropFov',
    label: m.camera_settings_crop_fov_title,
    description: m.camera_settings_crop_fov_description,
    group: stream,
  },
  {
    id: 'camera.framerate',
    label: m.camera_settings_framerate_title,
    description: m.camera_settings_framerate_description,
    group: stream,
  },
  {
    id: 'camera.automaticBitrate',
    label: m.camera_settings_automatic_bitrate_title,
    description: m.camera_settings_automatic_bitrate_description,
    group: stream,
  },
  {
    id: 'camera.bitrateMbps',
    label: m.camera_settings_bitrate_title,
    description: m.camera_settings_bitrate_description,
    group: stream,
    fallback: 'camera.automaticBitrate',
  },
  {
    id: 'camera.keyframeInterval',
    label: m.camera_settings_keyframe_interval_title,
    description: m.camera_settings_keyframe_interval_description,
    group: stream,
  },
  {
    id: 'camera.profile',
    label: m.camera_settings_profile_title,
    description: m.camera_settings_profile_description,
    group: stream,
  },
  {
    id: 'camera.level',
    label: m.camera_settings_level_title,
    description: m.camera_settings_level_description,
    group: stream,
  },
  {
    id: 'camera.image',
    label: image,
    description: m.camera_settings_image_description,
    section: true,
  },
  {
    id: 'camera.rotation',
    label: m.camera_settings_rotation_title,
    description: m.camera_settings_rotation_description,
    group: image,
  },
  {
    id: 'camera.awb',
    label: m.camera_settings_awb_title,
    description: m.camera_settings_awb_description,
    group: image,
  },
  {
    id: 'camera.denoise',
    label: m.camera_settings_denoise_title,
    description: m.camera_settings_denoise_description,
    group: image,
  },
  {
    id: 'camera.hflip',
    label: m.camera_settings_hflip_title,
    description: m.camera_settings_hflip_description,
    group: image,
  },
  {
    id: 'camera.vflip',
    label: m.camera_settings_vflip_title,
    description: m.camera_settings_vflip_description,
    group: image,
  },
  {
    id: 'camera.exposureValue',
    label: m.camera_settings_exposure_value_title,
    description: m.camera_settings_exposure_value_description,
    group: image,
  },
  {
    id: 'camera.brightness',
    label: m.camera_settings_brightness_title,
    description: m.camera_settings_brightness_description,
    group: image,
  },
  {
    id: 'camera.contrast',
    label: m.camera_settings_contrast_title,
    description: m.camera_settings_contrast_description,
    group: image,
  },
  {
    id: 'camera.saturation',
    label: m.camera_settings_saturation_title,
    description: m.camera_settings_saturation_description,
    group: image,
  },
  {
    id: 'camera.sharpness',
    label: m.camera_settings_sharpness_title,
    description: m.camera_settings_sharpness_description,
    group: image,
  },
]);

export const VIEW = onPage('/settings/rov/view', [
  {
    id: 'view.layouts',
    label: m.overlay_layout_choice_label,
    terms: [m.overlay_layout_new, m.overlay_layout_delete],
    section: true,
  },
  {
    id: 'view.layoutName',
    label: m.overlay_layout_name_label,
    fallback: 'view.layouts',
  },
  {
    id: 'view.canvas',
    label: m.overlay_layout_camera,
    description: m.overlay_layout_keyboard_hint,
    terms: [m.overlay_layout_reset, m.overlay_layout_canvas_label],
    section: true,
  },
  {
    id: 'view.widgetOptions',
    label: m.overlay_layout_widget_options,
    description: m.overlay_layout_no_selection,
    terms: [
      m.overlay_layout_size_title,
      m.capability_display,
      m.capability_icon,
      m.capability_label,
      m.capability_minimum,
      m.capability_maximum,
      m.capability_decay,
      m.capability_source,
    ],
    section: true,
  },
  {
    id: 'view.widgets',
    label: m.overlay_layout_palette_title,
    description: m.overlay_layout_palette_description,
    section: true,
  },
]);
