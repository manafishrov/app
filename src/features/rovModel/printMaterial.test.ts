import { BoxGeometry, Color, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import {
  createDefaultModelAppearance,
  setModelPartAppearance,
  TRANSLUCENT_COLOR,
} from '@/stores/modelAppearance';

import { MATERIAL_FINISHES, TRANSLUCENCY } from './constants';
import { applyModelAppearance, applyPrintMaterials } from './printMaterial';

const meshWith = (name: string): Mesh => {
  const material = new MeshStandardMaterial();
  material.name = name;
  return new Mesh(new BoxGeometry(), material);
};

describe('printed part materials', () => {
  it('replaces recolourable parts and leaves hardware alone', () => {
    const model = new Group();
    const body = meshWith('pla_primary');
    const screw = meshWith('steel');
    model.add(body, screw);
    applyPrintMaterials(model);
    expect(body.material).toBeInstanceOf(MeshPhysicalMaterial);
    expect(screw.material).toBeInstanceOf(MeshStandardMaterial);
    expect(screw.material).not.toBeInstanceOf(MeshPhysicalMaterial);
  });

  it('colours and finishes each part from the appearance', () => {
    const model = new Group();
    const propeller = meshWith('resin_propeller');
    model.add(propeller);
    applyPrintMaterials(model);
    applyModelAppearance(
      model,
      setModelPartAppearance(createDefaultModelAppearance(), 'propellers', {
        color: '#C12E1F',
        material: 'petg',
      }),
    );
    const { material } = propeller;
    expect(material).toBeInstanceOf(MeshPhysicalMaterial);
    if (material instanceof MeshPhysicalMaterial) {
      expect(material.color.getHexString()).toBe(new Color('#C12E1F').getHexString());
      expect(material.roughness).toBe(MATERIAL_FINISHES.petg.roughness);
    }
  });
});

const printedBody = (): { model: Group; body: Mesh } => {
  const model = new Group();
  const body = meshWith('pla_primary');
  model.add(body);
  applyPrintMaterials(model);
  return { model, body };
};

describe('translucent filament', () => {
  it('lets cloudy light through only for the translucent colour', () => {
    const { model, body } = printedBody();
    applyModelAppearance(
      model,
      setModelPartAppearance(createDefaultModelAppearance(), 'body', { color: TRANSLUCENT_COLOR }),
    );
    const { material } = body;
    if (!(material instanceof MeshPhysicalMaterial)) {
      throw new TypeError('expected a printed material');
    }
    expect(material.transmission).toBe(TRANSLUCENCY.pla.transmission);
    expect(material.roughness).toBeGreaterThan(MATERIAL_FINISHES.pla.roughness);
    applyModelAppearance(model, createDefaultModelAppearance());
    expect(material.transmission).toBe(0);
  });
});
