import * as m from '@/paraglide/messages';

import { onPage } from '../settingEntry';

export const SYSTEM = onPage('/settings/rov/system', [
  {
    id: 'system.rovName',
    label: m.general_rov_settings_rov_name_title,
    description: m.general_rov_settings_rov_name_description,
  },
  {
    id: 'system.fluidType',
    label: m.general_rov_settings_fluid_type_title,
    description: m.general_rov_settings_fluid_type_description,
  },
  {
    id: 'system.smoothingFactor',
    label: m.general_rov_settings_smoothing_factor_title,
    description: m.general_rov_settings_smoothing_factor_description,
  },
  {
    id: 'system.configBackup',
    label: m.general_rov_settings_config_backup_title,
    description: m.general_rov_settings_config_backup_description,
    terms: [
      m.general_rov_settings_config_backup_export,
      m.general_rov_settings_config_backup_import,
    ],
    section: true,
  },
]);

export const FIRMWARE = onPage('/settings/rov/firmware', [
  {
    id: 'firmware.rov',
    label: m.general_rov_settings_firmware_version_title,
    description: m.general_rov_settings_firmware_version_description,
    terms: [m.general_rov_settings_firmware_update_link],
    section: true,
  },
  {
    id: 'firmware.mcu',
    label: m.general_rov_settings_mcu_firmware_version_title,
    description: m.general_rov_settings_mcu_firmware_version_description,
    terms: [
      m.general_rov_settings_mcu_board_title,
      m.general_rov_settings_mcu_firmware_flash_button,
    ],
    section: true,
  },
  {
    id: 'firmware.esc',
    label: m.general_rov_settings_esc_firmware_version_title,
    description: m.general_rov_settings_esc_firmware_version_description,
    terms: [m.general_rov_settings_esc_firmware_flash_button],
    section: true,
  },
]);

export const MCU = onPage('/settings/rov/mcu', [
  {
    id: 'mcu.thrusterProtocol',
    label: m.general_rov_settings_thruster_protocol_title,
    description: m.general_rov_settings_thruster_protocol_description,
  },
  {
    id: 'mcu.dshotSpeed',
    label: m.general_rov_settings_dshot_speed_title,
    description: m.general_rov_settings_dshot_speed_description,
  },
]);

export const CALIBRATION = onPage('/settings/rov/calibration', [
  {
    id: 'calibration.pinSetup',
    label: m.calibration_thruster_pin_setup_title,
    description: m.calibration_thruster_pin_setup_description,
    terms: [
      m.calibration_thruster_pin_setup_pin_label,
      m.calibration_thruster_pin_setup_identifier_label,
      m.calibration_thruster_pin_setup_spin_direction_label,
      m.calibration_thruster_pin_setup_test_label,
      m.calibration_thruster_pin_setup_rpm_label,
      m.calibration_thruster_pin_setup_signal_quality_label,
    ],
    section: true,
  },
  {
    id: 'calibration.allocation',
    label: m.calibration_thruster_allocation_title,
    description: m.calibration_thruster_allocation_description,
    terms: [m.calibration_allocation_presets, m.calibration_allocation_reset],
    section: true,
  },
  {
    id: 'calibration.deadzoneAvoidance',
    label: m.calibration_deadzone_avoidance_title,
    description: m.calibration_deadzone_avoidance_description,
    terms: [
      m.calibration_deadzone_avoidance_add_row,
      m.calibration_deadzone_avoidance_generate_row,
    ],
    section: true,
  },
]);

export const POWER = onPage('/settings/rov/power', [
  {
    id: 'power.thrustersLimit',
    label: m.power_thrusters_limit_label,
    description: m.power_thrusters_limit_description,
  },
  {
    id: 'power.actionsLimit',
    label: m.power_actions_limit_label,
    description: m.power_actions_limit_description,
  },
  {
    id: 'power.regulatorLimit',
    label: m.power_regulator_limit_label,
    description: m.power_regulator_limit_description,
  },
  {
    id: 'power.minBatteryVoltage',
    label: m.power_min_battery_voltage_label,
    description: m.power_min_battery_voltage_description,
  },
  {
    id: 'power.maxBatteryVoltage',
    label: m.power_max_battery_voltage_label,
    description: m.power_max_battery_voltage_description,
  },
]);

export const ROV_CONNECTION = onPage('/settings/rov/connection', [
  {
    id: 'rovConnection.ipAddress',
    label: m.rov_connection_ip_address_label,
    description: m.rov_connection_ip_address_description,
  },
  {
    id: 'rovConnection.websocketPort',
    label: m.rov_connection_websocket_port_label,
    description: m.rov_connection_websocket_port_description,
  },
]);

export const CUSTOM_ACTIONS = onPage('/settings/rov/custom-actions', [
  {
    id: 'customActions.installed',
    label: m.custom_action_scripts_installed,
    terms: [
      m.custom_action_scripts_trigger,
      m.custom_action_scripts_delay,
      m.custom_action_scripts_enabled,
      m.custom_action_scripts_edit,
    ],
    section: true,
    requiresConnection: true,
  },
]);

const modelTerms = [m.model_material_label, m.model_color_label];

export const MODEL = onPage('/settings/rov/model', [
  {
    id: 'model.body',
    label: m.model_part_body,
    description: m.model_part_body_description,
    terms: modelTerms,
    section: true,
  },
  {
    id: 'model.accents',
    label: m.model_part_accents,
    description: m.model_part_accents_description,
    terms: modelTerms,
    section: true,
  },
  {
    id: 'model.thrusterHolders',
    label: m.model_part_thruster_holders,
    description: m.model_part_thruster_holders_description,
    terms: modelTerms,
    section: true,
  },
  {
    id: 'model.propellers',
    label: m.model_part_propellers,
    description: m.model_part_propellers_description,
    terms: modelTerms,
    section: true,
  },
]);
