import type { Component } from 'solid-js';

import AnchorIcon from '~icons/material-symbols/anchor';
import DownIcon from '~icons/material-symbols/arrow-downward';
import UpIcon from '~icons/material-symbols/arrow-upward';
import GripperIcon from '~icons/material-symbols/back-hand-outline';
import BoostIcon from '~icons/material-symbols/bolt-outline';
import ToolIcon from '~icons/material-symbols/build-outline';
import CutIcon from '~icons/material-symbols/content-cut';
import CompassIcon from '~icons/material-symbols/explore-outline';
import MarkerIcon from '~icons/material-symbols/flag-outline';
import TorchIcon from '~icons/material-symbols/flashlight-on-outline';
import HomeIcon from '~icons/material-symbols/home-outline';
import LightIcon from '~icons/material-symbols/lightbulb-outline';
import LockIcon from '~icons/material-symbols/lock-outline';
import MoveIcon from '~icons/material-symbols/open-with';
import CameraIcon from '~icons/material-symbols/photo-camera-outline';
import StartIcon from '~icons/material-symbols/play-arrow-outline';
import PowerIcon from '~icons/material-symbols/power-settings-new';
import ArmIcon from '~icons/material-symbols/precision-manufacturing-outline';
import SonarIcon from '~icons/material-symbols/radar';
import ResetIcon from '~icons/material-symbols/restart-alt';
import RotateIcon from '~icons/material-symbols/rotate-right';
import SampleIcon from '~icons/material-symbols/science-outline';
import SensorIcon from '~icons/material-symbols/sensors';
import StarIcon from '~icons/material-symbols/star-outline';
import StopIcon from '~icons/material-symbols/stop-outline';
import SyncIcon from '~icons/material-symbols/sync';
import VideoIcon from '~icons/material-symbols/videocam-outline';
import WarningIcon from '~icons/material-symbols/warning-outline';
import WaterIcon from '~icons/material-symbols/water-drop-outline';
import WavesIcon from '~icons/material-symbols/waves';

import * as m from '@/paraglide/messages';

type ActionIcon = { Icon: Component<{ class?: string }>; label: () => string };

/**
 * Icons an operator can put on a custom action button. The name is what a
 * layout stores, so entries may be added but not renamed.
 */
export const ACTION_ICONS = {
  light: { Icon: LightIcon, label: (): string => m.action_icon_light() },
  torch: { Icon: TorchIcon, label: (): string => m.action_icon_torch() },
  arm: { Icon: ArmIcon, label: (): string => m.action_icon_arm() },
  gripper: { Icon: GripperIcon, label: (): string => m.action_icon_gripper() },
  sample: { Icon: SampleIcon, label: (): string => m.action_icon_sample() },
  water: { Icon: WaterIcon, label: (): string => m.action_icon_water() },
  camera: { Icon: CameraIcon, label: (): string => m.action_icon_camera() },
  video: { Icon: VideoIcon, label: (): string => m.action_icon_video() },
  sensor: { Icon: SensorIcon, label: (): string => m.action_icon_sensor() },
  sonar: { Icon: SonarIcon, label: (): string => m.action_icon_sonar() },
  anchor: { Icon: AnchorIcon, label: (): string => m.action_icon_anchor() },
  compass: { Icon: CompassIcon, label: (): string => m.action_icon_compass() },
  waves: { Icon: WavesIcon, label: (): string => m.action_icon_waves() },
  power: { Icon: PowerIcon, label: (): string => m.action_icon_power() },
  start: { Icon: StartIcon, label: (): string => m.action_icon_start() },
  stop: { Icon: StopIcon, label: (): string => m.action_icon_stop() },
  reset: { Icon: ResetIcon, label: (): string => m.action_icon_reset() },
  sync: { Icon: SyncIcon, label: (): string => m.action_icon_sync() },
  home: { Icon: HomeIcon, label: (): string => m.action_icon_home() },
  lock: { Icon: LockIcon, label: (): string => m.action_icon_lock() },
  tool: { Icon: ToolIcon, label: (): string => m.action_icon_tool() },
  cut: { Icon: CutIcon, label: (): string => m.action_icon_cut() },
  boost: { Icon: BoostIcon, label: (): string => m.action_icon_boost() },
  warning: { Icon: WarningIcon, label: (): string => m.action_icon_warning() },
  marker: { Icon: MarkerIcon, label: (): string => m.action_icon_marker() },
  star: { Icon: StarIcon, label: (): string => m.action_icon_star() },
  up: { Icon: UpIcon, label: (): string => m.action_icon_up() },
  down: { Icon: DownIcon, label: (): string => m.action_icon_down() },
  rotate: { Icon: RotateIcon, label: (): string => m.action_icon_rotate() },
  move: { Icon: MoveIcon, label: (): string => m.action_icon_move() },
} satisfies Record<string, ActionIcon>;

export type ActionIconName = keyof typeof ACTION_ICONS;

const [undef] = [] as undefined[];

/** The icon a widget asks for, or undefined when it has none or names one this app lacks. */
export const actionIcon = (name: string | undefined): ActionIcon | undefined =>
  name !== undef && Object.hasOwn(ACTION_ICONS, name)
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Checked with hasOwn above.
      ACTION_ICONS[name as ActionIconName]
    : undef;
