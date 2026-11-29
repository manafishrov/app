import type { Accessor, JSX, Resource } from 'solid-js';

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { logError } from '@/lib/log';

import {
  CAMERA_ASPECT,
  CAMERA_DISTANCE,
  CAMERA_ELEVATION_DEGREES,
  CAMERA_FAR,
  CAMERA_FOV,
  CAMERA_NEAR,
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
  MODEL_RADIUS,
  RIM_LIGHT_COLOR,
  RIM_LIGHT_INTENSITY,
  RIM_LIGHT_X,
  RIM_LIGHT_Y,
  RIM_LIGHT_Z,
  TONE_MAPPING_EXPOSURE,
} from './constants';
import { applyPrintMaterials } from './printMaterial';

export type Model3DAttitudeIndicatorProps = {
  size: number;
  pitch: number;
  roll: number;
  yaw: number;
  desiredYaw: number;
  autoStabilization: boolean;
  style?: JSX.CSSProperties;
};

/** Centre the model and scale it so it stays in view at any attitude. */
const fitModel = (model: THREE.Object3D): void => {
  const sphere = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere());
  const scale = MODEL_RADIUS / sphere.radius;
  model.scale.multiplyScalar(scale);
  model.position.sub(sphere.center.multiplyScalar(scale));
};

export const loadModel = (url: string): Promise<THREE.Group> => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return loader.loadAsync(url).then((gltf) => {
    applyPrintMaterials(gltf.scene);
    fitModel(gltf.scene);
    return gltf.scene;
  });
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
  const elevation = THREE.MathUtils.degToRad(CAMERA_ELEVATION_DEGREES);
  camera.position.set(
    0,
    CAMERA_DISTANCE * Math.sin(elevation),
    CAMERA_DISTANCE * Math.cos(elevation),
  );
  camera.lookAt(0, 0, 0);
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
  return { scene, environment, camera, modelGroup, renderer, size };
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
  updateModelRotation(state.modelGroup, props);
  state.renderer.render(state.scene, state.camera);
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
};
