import { createUniqueId, type Component, type JSX } from 'solid-js';

import { AttitudeReadings } from '../AttitudeReadings';

type ClassicAttitudeIndicatorProps = {
  size: number;
  pitch: number;
  roll: number;
  yaw: number;
  desiredPitch: number;
  desiredRoll: number;
  desiredYaw: number;
  autoStabilization: boolean;
  style?: JSX.CSSProperties;
};

import { CONST } from './constants';
import { AircraftSymbol, PitchLadder, RollIndicator } from './Marks';
import { getCenter, getRadius, getDeltaYaw } from './math';

const ClassicAttitudeIndicator: Component<ClassicAttitudeIndicatorProps> = (props) => {
  const center = (): number => getCenter(props.size);
  const radius = (): number => getRadius(props.size);
  const clipId = `instrument-face-${createUniqueId()}`;

  return (
    <div class='overlay-surface attitude-instrument' style={props.style}>
      <svg class='attitude-diagram' aria-hidden='true' viewBox={`0 0 ${props.size} ${props.size}`}>
        <defs>
          <clipPath id={clipId}>
            <circle cx={center()} cy={center()} r={radius()} />
          </clipPath>
        </defs>
        <circle
          cx={center()}
          cy={center()}
          r={radius()}
          fill='transparent'
          stroke='currentColor'
          stroke-opacity={CONST.OPACITY}
          stroke-width={props.size * CONST.W_NORM}
        />
        <g clip-path={`url(#${clipId})`}>
          <PitchLadder size={props.size} center={center()} pitch={props.pitch} roll={props.roll} />
        </g>
        <RollIndicator size={props.size} center={center()} roll={props.roll} />
        <AircraftSymbol size={props.size} center={center()} />
      </svg>
      <AttitudeReadings
        pitch={props.pitch}
        roll={props.roll}
        deltaYaw={getDeltaYaw(props.desiredYaw, props.yaw)}
        autoStabilization={props.autoStabilization}
      />
    </div>
  );
};

export { ClassicAttitudeIndicator };
