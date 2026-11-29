import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { CLEAR_PART_OPACITY, CLEAR_PART_ROUGHNESS, MODEL_RADIUS } from './constants';
import { applyPrintMaterials } from './printMaterial';

/** Centre the model and scale it so it stays in view at any attitude. */
const fitModel = (model: THREE.Object3D): void => {
  const sphere = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere());
  const scale = MODEL_RADIUS / sphere.radius;
  model.scale.multiplyScalar(scale);
  model.position.sub(sphere.center.multiplyScalar(scale));
};

/**
 * Draw clear parts (the acrylic tube, potting, lenses) as plain see-through
 * surfaces. Refraction would blur the electronics behind them, unlike the real
 * tube, and costs a second render pass.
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
