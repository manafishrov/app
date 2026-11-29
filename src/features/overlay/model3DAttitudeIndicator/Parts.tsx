import type { Accessor, JSX, Resource } from 'solid-js';

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import type { ModelAppearance } from '@/stores/modelAppearance';

import { applyModelAppearance } from '@/features/rovModel/printMaterial';
import { findRotors } from '@/features/rovModel/thrusters';
import { logError } from '@/lib/log';

import {
  CAMERA_ASPECT,
  CAMERA_FAR,
  CAMERA_FOV,
  CAMERA_NEAR,
  CAMERA_Z,
  DEGREES_HALF_CIRCLE,
  DEGREES_IN_CIRCLE,
  DEGREES_ONE_AND_HALF_CIRCLE,
  ENVIRONMENT_BLUR,
  ENVIRONMENT_INTENSITY,
  KEY_LIGHT_COLOR,
  KEY_LIGHT_INTENSITY,
  KEY_LIGHT_X,
  KEY_LIGHT_Y,
  KEY_LIGHT_Z,
  MAX_VISUAL_REVOLUTIONS_PER_SECOND,
  MILLISECONDS_PER_SECOND,
  RIM_LIGHT_COLOR,
  RIM_LIGHT_INTENSITY,
  RIM_LIGHT_X,
  RIM_LIGHT_Y,
  RIM_LIGHT_Z,
  RPM_PER_VISUAL_REVOLUTION,
  TONE_MAPPING_EXPOSURE,
} from './constants';

export type Model3DAttitudeIndicatorProps = {
  size: number;
  pitch: number;
  roll: number;
  yaw: number;
  desiredYaw: number;
  autoStabilization: boolean;
  /** RPM of each thruster identifier; spins that thruster's propeller. */
  thrusterRpms?: readonly number[];
  /** Part colours and print materials; the model's own when omitted. */
  appearance?: ModelAppearance;
  style?: JSX.CSSProperties;
};

export const calculateDeltaYaw = (desiredYaw: number, yaw: number): number => {
  const delta = desiredYaw - yaw;
  return ((delta + DEGREES_ONE_AND_HALF_CIRCLE) % DEGREES_IN_CIRCLE) - DEGREES_HALF_CIRCLE;
};

const addLights = (scene: THREE.Scene): void => {
  const keyLight = new THREE.DirectionalLight(KEY_LIGHT_COLOR, KEY_LIGHT_INTENSITY);
  keyLight.position.set(KEY_LIGHT_X, KEY_LIGHT_Y, KEY_LIGHT_Z);
  const rimLight = new THREE.DirectionalLight(RIM_LIGHT_COLOR, RIM_LIGHT_INTENSITY);
  rimLight.position.set(RIM_LIGHT_X, RIM_LIGHT_Y, RIM_LIGHT_Z);
  scene.add(keyLight, rimLight);
  scene.environmentIntensity = ENVIRONMENT_INTENSITY;
};

export const setupScene = (): { scene: THREE.Scene; camera: THREE.PerspectiveCamera } => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, CAMERA_ASPECT, CAMERA_NEAR, CAMERA_FAR);
  camera.position.set(0, 0, CAMERA_Z);
  addLights(scene);
  return { scene, camera };
};

export const updateModelRotation = (
  modelGroup: THREE.Group,
  props: Model3DAttitudeIndicatorProps,
): void => {
  const yawRotation = props.autoStabilization
    ? (calculateDeltaYaw(props.desiredYaw, props.yaw) * Math.PI) / DEGREES_HALF_CIRCLE
    : 0;
  modelGroup.rotation.set(
    (props.pitch * Math.PI) / DEGREES_HALF_CIRCLE,
    yawRotation,
    // Three.js has upward-positive Y; positive vehicle roll lowers the right edge on screen.
    (-props.roll * Math.PI) / DEGREES_HALF_CIRCLE,
  );
};

export const createRenderer = (canvasRef: HTMLCanvasElement, size: number): THREE.WebGLRenderer => {
  const renderer = new THREE.WebGLRenderer({
    canvas: canvasRef,
    alpha: true,
    antialias: true,
    // Retain the last pose when scrolling recomposites this idle canvas.
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(size, size);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = TONE_MAPPING_EXPOSURE;
  return renderer;
};

/** Soft studio reflections; without them the printed plastic looks flat. */
const createEnvironment = (renderer: THREE.WebGLRenderer): THREE.Texture => {
  const generator = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const { texture } = generator.fromScene(room, ENVIRONMENT_BLUR);
  room.dispose();
  generator.dispose();
  return texture;
};

type RenderState = {
  scene: THREE.Scene;
  environment: THREE.Texture;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  modelGroup: THREE.Group;
  model: THREE.Group;
  rotors: (THREE.Object3D | undefined)[];
  appearance?: ModelAppearance;
  size: number;
};

const createRenderState = (
  canvas: HTMLCanvasElement,
  model: THREE.Group,
  size: number,
): RenderState => {
  const { scene, camera } = setupScene();
  const renderer = createRenderer(canvas, size);
  const environment = createEnvironment(renderer);
  scene.environment = environment;
  const modelGroup = new THREE.Group();
  modelGroup.add(model);
  scene.add(modelGroup);
  return {
    scene,
    environment,
    camera,
    modelGroup,
    model,
    rotors: findRotors(model),
    renderer,
    size,
  };
};

const useCanvasVisible = (getCanvasRef: () => HTMLCanvasElement | undefined): Accessor<boolean> => {
  const [visible, setVisible] = createSignal(false);
  onMount(() => {
    const canvas = getCanvasRef();
    if (!canvas) {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      setVisible(entries.some((entry) => entry.isIntersecting));
    });
    observer.observe(canvas);
    onCleanup(() => {
      observer.disconnect();
    });
  });
  return visible;
};

const renderModel = (state: RenderState, props: Model3DAttitudeIndicatorProps): void => {
  if (state.size !== props.size) {
    state.renderer.setSize(props.size, props.size);
    state.size = props.size;
  }
  if (props.appearance && props.appearance !== state.appearance) {
    applyModelAppearance(state.model, props.appearance);
    state.appearance = props.appearance;
  }
  updateModelRotation(state.modelGroup, props);
  state.renderer.render(state.scene, state.camera);
};

/** Propeller speed on screen: proportional to RPM, capped below aliasing. */
export const visualRevolutionsPerSecond = (rpm: number): number =>
  Math.min(Math.abs(rpm) / RPM_PER_VISUAL_REVOLUTION, MAX_VISUAL_REVOLUTIONS_PER_SECOND);

const FULL_TURN = THREE.MathUtils.DEG2RAD * DEGREES_IN_CIRCLE;

export const spinRotors = (
  rotors: readonly (THREE.Object3D | undefined)[],
  rpms: readonly number[],
  seconds: number,
): void => {
  for (const [thruster, rotor] of rotors.entries()) {
    const rpm = rpms[thruster] ?? 0;
    if (rotor && rpm !== 0) {
      rotor.rotateY(FULL_TURN * visualRevolutionsPerSecond(rpm) * seconds);
    }
  }
};

/** Animate the propellers while any thruster turns; stop when all are still. */
const useSpinningRotors = (
  props: Model3DAttitudeIndicatorProps,
  state: Accessor<RenderState | undefined>,
  visible: Accessor<boolean>,
): void => {
  const spinning = createMemo(() => (props.thrusterRpms ?? []).some((rpm) => rpm !== 0));
  createEffect(() => {
    const current = state();
    if (!current || !visible() || !spinning()) {
      return;
    }
    let last = performance.now();
    let frame = 0;
    const tick = (now: number): void => {
      spinRotors(
        current.rotors,
        untrack(() => props.thrusterRpms ?? []),
        (now - last) / MILLISECONDS_PER_SECOND,
      );
      last = now;
      current.renderer.render(current.scene, current.camera);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    onCleanup(() => {
      cancelAnimationFrame(frame);
    });
  });
};

/** Paint changed telemetry when visible; an idle or off-screen instrument needs no frames. */
export const useModel3DAttitudeIndicator = (
  props: Model3DAttitudeIndicatorProps,
  gltf: Resource<THREE.Group>,
  getCanvasRef: () => HTMLCanvasElement | undefined,
): void => {
  const [state, setState] = createSignal<RenderState>();
  const visible = useCanvasVisible(getCanvasRef);

  createEffect(() => {
    if (gltf.state === 'errored') {
      logError('Error loading 3D model:', gltf.error);
      return;
    }
    const model = gltf();
    const canvas = getCanvasRef();
    if (!model || !canvas) {
      return;
    }
    const current = createRenderState(
      canvas,
      model,
      untrack(() => props.size),
    );
    setState(current);
    onCleanup(() => {
      current.environment.dispose();
      current.renderer.dispose();
    });
  });

  createEffect(() => {
    const current = state();
    if (current && visible()) {
      renderModel(current, props);
    }
  });

  useSpinningRotors(props, state, visible);
};
