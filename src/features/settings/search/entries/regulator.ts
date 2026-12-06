import * as m from '@/paraglide/messages';

import { onPage } from '../settingEntry';

const pitch = m.regulator_pid_pitch_title;
const yaw = m.regulator_direction_coefficients_yaw;
const roll = m.regulator_pid_roll_title;
const depth = m.regulator_pid_depth_title;
const directions = m.regulator_direction_coefficients_title;

export const REGULATOR = onPage('/settings/rov/regulator', [
  {
    id: 'regulator.fpvMode',
    label: m.regulator_fpv_mode_title,
    description: m.regulator_fpv_mode_description,
  },
  {
    id: 'regulator.pitch',
    label: pitch,
    description: m.regulator_pid_pitch_description,
    section: true,
  },
  { id: 'regulator.pitch.kp', label: m.regulator_pid_kp, group: pitch },
  { id: 'regulator.pitch.ki', label: m.regulator_pid_ki, group: pitch },
  { id: 'regulator.pitch.kd', label: m.regulator_pid_kd, group: pitch },
  {
    id: 'regulator.pitch.rate',
    label: m.regulator_pid_pitch_rate_label,
    description: m.regulator_pid_pitch_rate_description,
    group: pitch,
  },
  { id: 'regulator.yaw', label: yaw, description: m.regulator_pid_yaw_description, section: true },
  { id: 'regulator.yaw.kp', label: m.regulator_pid_kp, group: yaw },
  { id: 'regulator.yaw.ki', label: m.regulator_pid_ki, group: yaw },
  { id: 'regulator.yaw.kd', label: m.regulator_pid_kd, group: yaw },
  {
    id: 'regulator.yaw.rate',
    label: m.regulator_pid_yaw_rate_label,
    description: m.regulator_pid_yaw_rate_description,
    group: yaw,
  },
  {
    id: 'regulator.roll',
    label: roll,
    description: m.regulator_pid_roll_description,
    section: true,
  },
  { id: 'regulator.roll.kp', label: m.regulator_pid_kp, group: roll },
  { id: 'regulator.roll.ki', label: m.regulator_pid_ki, group: roll },
  { id: 'regulator.roll.kd', label: m.regulator_pid_kd, group: roll },
  {
    id: 'regulator.roll.rate',
    label: m.regulator_pid_roll_rate_label,
    description: m.regulator_pid_roll_rate_description,
    group: roll,
  },
  {
    id: 'regulator.depth',
    label: depth,
    description: m.regulator_pid_depth_description,
    section: true,
  },
  { id: 'regulator.depth.kp', label: m.regulator_pid_kp, group: depth },
  { id: 'regulator.depth.ki', label: m.regulator_pid_ki, group: depth },
  { id: 'regulator.depth.kd', label: m.regulator_pid_kd, group: depth },
  {
    id: 'regulator.depth.rate',
    label: m.regulator_pid_depth_rate_label,
    description: m.regulator_pid_depth_rate_description,
    group: depth,
  },
  {
    id: 'regulator.directionCoefficients',
    label: directions,
    description: m.regulator_direction_coefficients_description,
    section: true,
  },
  {
    id: 'regulator.surge',
    label: m.regulator_direction_coefficients_surge,
    description: m.calibration_thruster_allocation_surge_tooltip,
    group: directions,
  },
  {
    id: 'regulator.heave',
    label: m.regulator_direction_coefficients_heave,
    description: m.calibration_thruster_allocation_heave_tooltip,
    group: directions,
  },
  {
    id: 'regulator.sway',
    label: m.regulator_direction_coefficients_sway,
    description: m.calibration_thruster_allocation_sway_tooltip,
    group: directions,
  },
]);
