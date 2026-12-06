import type { Component, JSXElement } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@manafishrov/ui/card';
import { Select } from '@manafishrov/ui/select';
import { toast } from '@manafishrov/ui/toaster';

import { SettingAnchor } from '@/features/settings/search/SettingAnchor';
import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';
import {
  createDefaultModelAppearance,
  FILAMENT_COLORS,
  isTranslucent,
  MODEL_PARTS,
  type ModelAppearance,
  type ModelPart,
  type ModelPartAppearance,
  PRINT_MATERIALS,
  type PrintMaterial,
  resolveModelAppearance,
  setModelPartAppearance,
} from '@/stores/modelAppearance';
import { rovConfigStore } from '@/stores/rovConfig';
import { setRovConfig } from '@/tauri';

import { ModelPreview } from './ModelPreview';

const PART_LABELS: Record<ModelPart, { title: () => string; description: () => string }> = {
  body: { title: m.model_part_body, description: m.model_part_body_description },
  accents: { title: m.model_part_accents, description: m.model_part_accents_description },
  thrusterHolders: {
    title: m.model_part_thruster_holders,
    description: m.model_part_thruster_holders_description,
  },
  propellers: { title: m.model_part_propellers, description: m.model_part_propellers_description },
};

const MATERIAL_LABELS: Record<PrintMaterial, () => string> = {
  pla: m.model_material_pla,
  petg: m.model_material_petg,
  abs: m.model_material_abs,
  resin: m.model_material_resin,
};

const sameColor = (left: string, right: string): boolean =>
  left.toUpperCase() === right.toUpperCase();

const colorName = (value: string): string => {
  const filament = FILAMENT_COLORS.find((color) => sameColor(color.value, value));
  return filament ? filament.name : value;
};

/** The translucent swatch looks milky and lets the card show through. */
const swatchBackground = (value: string): string =>
  isTranslucent(value) ? 'linear-gradient(135deg, #ffffffe6, #ffffff33)' : value;

const ColorSwatches: Component<{ value: string; onChange: (value: string) => void }> = (props) => (
  <div class='flex flex-col gap-2'>
    <span class='text-sm font-medium'>
      {m.model_color_label()}: <span class='text-muted-foreground'>{colorName(props.value)}</span>
    </span>
    <div class='flex flex-wrap gap-1.5' role='group' aria-label={m.model_color_label()}>
      <For each={FILAMENT_COLORS}>
        {(color): JSXElement => (
          <button
            type='button'
            title={color.name}
            aria-label={color.name}
            aria-pressed={sameColor(color.value, props.value)}
            class='size-7 rounded-full border border-border shadow-xs transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-2 aria-pressed:ring-offset-background'
            style={{ background: swatchBackground(color.value) }}
            onClick={() => {
              props.onChange(color.value);
            }}
          />
        )}
      </For>
    </div>
  </div>
);

const PartCard: Component<{
  part: ModelPart;
  value: ModelPartAppearance;
  onChange: (change: Partial<ModelPartAppearance>) => void;
}> = (props) => (
  <SettingAnchor id={`model.${props.part}` as const}>
    <Card size='sm'>
      <CardHeader>
        <CardTitle>{PART_LABELS[props.part].title()}</CardTitle>
        <CardDescription>{PART_LABELS[props.part].description()}</CardDescription>
      </CardHeader>
      <CardContent class='flex flex-col gap-4'>
        <div class='flex flex-col gap-2'>
          <span class='text-sm font-medium'>{m.model_material_label()}</span>
          <Select.Tabs
            items={PRINT_MATERIALS.map((material) => ({
              value: material,
              label: MATERIAL_LABELS[material](),
            }))}
            value={props.value.material}
            onValueChange={(value) => {
              const material = PRINT_MATERIALS.find((option) => option === value);
              if (material) {
                props.onChange({ material });
              }
            }}
          />
        </div>
        <ColorSwatches
          value={props.value.color}
          onChange={(color) => {
            props.onChange({ color });
          }}
        />
      </CardContent>
    </Card>
  </SettingAnchor>
);

/**
 * Colours and print materials of the ROV's 3D model, saved on the ROV so every
 * device shows it the same way. Changes show at once and roll back if the ROV
 * does not confirm them.
 */
export const ModelAppearanceEditor: Component = () => {
  const [draft, setDraft] = createSignal<ModelAppearance>();
  const appearance = (): ModelAppearance =>
    draft() ?? resolveModelAppearance(rovConfigStore.modelAppearance);

  const save = (next: ModelAppearance): void => {
    setDraft(next);
    setRovConfig({ modelAppearance: next })
      .catch((error: unknown) => {
        logError('Failed to save model appearance:', error);
        toast.create({ title: m.model_save_failed(), type: 'error' });
      })
      .finally(() => {
        if (draft() === next) {
          setDraft();
        }
      });
  };

  return (
    <div class='flex flex-col gap-6 lg:flex-row lg:items-start'>
      <div class='flex flex-col items-center gap-3 lg:sticky lg:top-0'>
        <ModelPreview appearance={appearance()} />
        <Button
          variant='outline'
          size='sm'
          onClick={() => {
            save(createDefaultModelAppearance());
          }}
        >
          {m.model_reset()}
        </Button>
      </div>
      <div class='flex min-w-0 flex-1 flex-col gap-4'>
        <For each={MODEL_PARTS}>
          {(part): JSXElement => (
            <PartCard
              part={part}
              value={appearance().parts[part]}
              onChange={(change) => {
                save(setModelPartAppearance(appearance(), part, change));
              }}
            />
          )}
        </For>
      </div>
    </div>
  );
};
