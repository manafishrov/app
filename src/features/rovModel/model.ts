import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import {
  CLEAR_PART_EDGE_OPACITY,
  CLEAR_PART_OPACITY,
  CLEAR_PART_ROUGHNESS,
  MODEL_RADIUS,
} from './constants';
import { applyPrintMaterials } from './printMaterial';

/** Centre the model and scale it so it stays in view at any attitude. */
const fitModel = (model: THREE.Object3D): void => {
  const sphere = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere());
  const scale = MODEL_RADIUS / sphere.radius;
  model.scale.multiplyScalar(scale);
  model.position.sub(sphere.center.multiplyScalar(scale));
};

/**
 * Like glass, clear parts are nearly invisible face on and reflect more towards
 * their edges, where they become visible.
 */
const GLASS_EDGES = `
float mfFacing = abs(dot(normalize(vViewPosition), normal));
diffuseColor.a = mix(diffuseColor.a, mfEdgeOpacity, pow(1.0 - mfFacing, 3.0));
#include <opaque_fragment>
`;

const fadeLikeGlass = (material: THREE.MeshPhysicalMaterial): void => {
  material.onBeforeCompile = (shader): void => {
    Object.assign(shader.uniforms, { mfEdgeOpacity: { value: CLEAR_PART_EDGE_OPACITY } });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float mfEdgeOpacity;')
      .replace('#include <opaque_fragment>', GLASS_EDGES);
  };
  material.customProgramCacheKey = (): string => 'manafish-glass';
};

/**
 * Draw clear parts (the acrylic tube, potting, lenses) without refraction,
 * which would blur the electronics behind them, unlike the real tube, and costs
 * a second render pass.
 */
const makeClearPartsSeeThrough = (model: THREE.Object3D): void => {
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) {
      return;
    }
    for (const material of [object.material].flat()) {
      if (material instanceof THREE.MeshPhysicalMaterial && material.transmission > 0) {
        material.transmission = 0;
        material.transparent = true;
        material.opacity = CLEAR_PART_OPACITY;
        material.roughness = CLEAR_PART_ROUGHNESS;
        material.depthWrite = false;
        fadeLikeGlass(material);
      }
    }
  });
};

export const loadModel = (url: string): Promise<THREE.Group> => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return loader.loadAsync(url).then((gltf) => {
    applyPrintMaterials(gltf.scene);
    makeClearPartsSeeThrough(gltf.scene);
    fitModel(gltf.scene);
    return gltf.scene;
  });
};
