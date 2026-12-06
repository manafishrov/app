import type { Component, JSXElement } from 'solid-js';

import { useAppForm } from '@manafishrov/ui/form';
import { z } from 'zod';

import { SettingAnchor } from '@/features/settings/search/SettingAnchor';
import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';
import { configStore } from '@/stores/config';
import { rovConfigStore } from '@/stores/rovConfig';
import { setRovConfig } from '@/tauri';
import { playConfirmHaptic } from '@/tauri/gamepad';

import { HighPowerWarningDialog } from './HighPowerWarningDialog';
import { saveRovConfigForm } from './rovConfigForm';

const MAX_POWER = 100;
const POWER_WARNING_THRESHOLD = 40;
const SLIDER_CLASS =
  'max-w-sm **:data-[slot=slider-track]:relative **:data-[slot=slider-track]:bg-linear-to-r **:data-[slot=slider-track]:from-green-500 **:data-[slot=slider-track]:via-yellow-500 **:data-[slot=slider-track]:to-red-500 [&_[data-slot=slider-track]::after]:content-[""] [&_[data-slot=slider-track]::after]:absolute [&_[data-slot=slider-track]::after]:inset-0 [&_[data-slot=slider-track]::after]:left-[calc(100%-var(--slider-range-end,0%))] [&_[data-slot=slider-track]::after]:bg-muted [&_[data-slot=slider-track]::after]:rounded-full **:data-[slot=slider-range]:bg-transparent [&_[data-scope=slider][data-part=value-text]::after]:content-["%"]';

const formSchema = z
  .object({
    thrustersLimit: z.array(z.number().min(0).max(MAX_POWER)),
    actionsLimit: z.array(z.number().min(0).max(MAX_POWER)),
    regulatorLimit: z.array(z.number().min(0).max(MAX_POWER)),
    minBatteryVoltage: z.number().positive(m.validation_must_be_positive_voltage()),
    maxBatteryVoltage: z.number().positive(m.validation_must_be_positive_voltage()),
  })
  .refine((data) => data.minBatteryVoltage < data.maxBatteryVoltage, {
    message: m.validation_min_voltage_less_than_max(),
    path: ['minBatteryVoltage'],
  });

type PowerFormValues = z.infer<typeof formSchema>;

type PowerSliderName = 'thrustersLimit' | 'actionsLimit' | 'regulatorLimit';
type WarnedSliderName = 'thrustersLimit' | 'regulatorLimit';

type PowerFieldApi = {
  SliderField: (props: {
    class?: string;
    label: string;
    description?: string;
    min?: number;
    max?: number;
    step?: number;
    onValueChangeEnd?: (details: { value: number[] }) => void;
  }) => JSXElement;
  NumberInputField: (props: {
    label: string;
    description?: string;
    min?: number;
    step?: number;
  }) => JSXElement;
};

type PowerFieldName = PowerSliderName | 'minBatteryVoltage' | 'maxBatteryVoltage';

type PowerFieldRenderer = (props: {
  name: PowerFieldName;
  children: (field: PowerFieldApi) => JSXElement;
}) => JSXElement;

type PowerSliderFieldsProps = {
  AppField: PowerFieldRenderer;
  onSliderEnd: (name: WarnedSliderName, value: number[]) => void;
};

/** A power limit slider; the thruster and regulator limits warn when raised past the threshold. */
const PowerSliderField: Component<{
  AppField: PowerFieldRenderer;
  name: PowerSliderName;
  label: string;
  description: string;
  onSliderEnd?: (value: number[]) => void;
}> = (props) => (
  <SettingAnchor id={`power.${props.name}` as const}>
    <props.AppField name={props.name}>
      {(field) => (
        <field.SliderField
          class={SLIDER_CLASS}
          label={props.label}
          description={props.description}
          min={0}
          max={MAX_POWER}
          step={1}
          onValueChangeEnd={(details): void => {
            if (props.onSliderEnd) {
              props.onSliderEnd(details.value);
            }
          }}
        />
      )}
    </props.AppField>
  </SettingAnchor>
);

const PowerSliderFields: Component<PowerSliderFieldsProps> = (props) => (
  <>
    <PowerSliderField
      AppField={props.AppField}
      name='thrustersLimit'
      label={m.power_thrusters_limit_label()}
      description={m.power_thrusters_limit_description()}
      onSliderEnd={(value) => {
        props.onSliderEnd('thrustersLimit', value);
      }}
    />
    <PowerSliderField
      AppField={props.AppField}
      name='actionsLimit'
      label={m.power_actions_limit_label()}
      description={m.power_actions_limit_description()}
    />
    <PowerSliderField
      AppField={props.AppField}
      name='regulatorLimit'
      label={m.power_regulator_limit_label()}
      description={m.power_regulator_limit_description()}
      onSliderEnd={(value) => {
        props.onSliderEnd('regulatorLimit', value);
      }}
    />
  </>
);

const PowerVoltageFields: Component<{ AppField: PowerFieldRenderer }> = (props) => (
  <>
    <SettingAnchor id='power.minBatteryVoltage'>
      <props.AppField name='minBatteryVoltage'>
        {(field) => (
          <field.NumberInputField
            label={m.power_min_battery_voltage_label()}
            description={m.power_min_battery_voltage_description()}
            min={0}
            step={0.1}
          />
        )}
      </props.AppField>
    </SettingAnchor>
    <SettingAnchor id='power.maxBatteryVoltage'>
      <props.AppField name='maxBatteryVoltage'>
        {(field) => (
          <field.NumberInputField
            label={m.power_max_battery_voltage_label()}
            description={m.power_max_battery_voltage_description()}
            min={0}
            step={0.1}
          />
        )}
      </props.AppField>
    </SettingAnchor>
  </>
);

const PowerFields: Component<PowerSliderFieldsProps> = (props) => (
  <>
    <PowerSliderFields AppField={props.AppField} onSliderEnd={props.onSliderEnd} />
    <PowerVoltageFields AppField={props.AppField} />
  </>
);

const submitPowerSettings = (value: PowerFormValues): Promise<void> => {
  const thrustersLimit = value.thrustersLimit[0] ?? rovConfigStore.power.thrustersLimit;
  const actionsLimit = value.actionsLimit[0] ?? rovConfigStore.power.actionsLimit;
  const regulatorLimit = value.regulatorLimit[0] ?? rovConfigStore.power.regulatorLimit;
  return setRovConfig({
    power: {
      thrustersLimit,
      actionsLimit,
      regulatorLimit,
      minBatteryVoltage: value.minBatteryVoltage,
      maxBatteryVoltage: value.maxBatteryVoltage,
    },
  });
};

type HighPowerForm = {
  getFieldValue: (name: WarnedSliderName) => number[];
  setFieldValue: (name: WarnedSliderName, value: number[]) => void;
  handleSubmit: () => Promise<void>;
};

type HighPowerWarningController = {
  pendingField: () => WarnedSliderName | undefined;
  isConfirmed: (value: PowerFormValues) => boolean;
  handleSliderEnd: (name: WarnedSliderName, value: number[]) => void;
  confirmHighPower: (form: HighPowerForm) => void;
  cancelHighPower: (form: HighPowerForm) => void;
  settle: () => void;
};

const WARNED_SLIDERS: WarnedSliderName[] = ['thrustersLimit', 'regulatorLimit'];

/**
 * Holds a warned limit raised past the threshold back from the ROV until it is confirmed.
 * The baseline is the limit the ROV acknowledged, so a rejected save never counts as
 * confirmed. A confirmation approves only the exact value accepted, until its save settles.
 */
const createHighPowerWarning = (): HighPowerWarningController => {
  const approved = new Map<WarnedSliderName, number>();
  const [pendingField, setPendingField] = createSignal<WarnedSliderName>();
  const needsConfirmation = (name: WarnedSliderName, value: number): boolean =>
    value > POWER_WARNING_THRESHOLD &&
    rovConfigStore.power[name] <= POWER_WARNING_THRESHOLD &&
    value !== approved.get(name);

  return {
    pendingField,
    isConfirmed: (value): boolean =>
      WARNED_SLIDERS.every((name) => !needsConfirmation(name, value[name][0] ?? 0)),
    handleSliderEnd: (name, value): void => {
      if (needsConfirmation(name, value[0] ?? 0)) {
        playConfirmHaptic(configStore.selectedGamepadId);
        setPendingField(name);
      }
    },
    confirmHighPower: (form): void => {
      const name = pendingField();
      const [value] = name ? form.getFieldValue(name) : [];
      if (name && typeof value === 'number') {
        approved.set(name, value);
      }
      setPendingField();
      // Autosubmit skipped the value while it was unconfirmed and will not see a new change.
      form.handleSubmit().catch(logError);
    },
    cancelHighPower: (form): void => {
      const name = pendingField();
      if (name) {
        form.setFieldValue(name, [rovConfigStore.power[name]]);
      }
      setPendingField();
    },
    settle: (): void => {
      approved.clear();
    },
  };
};

const getDefaultFormValues = (): PowerFormValues => ({
  thrustersLimit: [rovConfigStore.power.thrustersLimit],
  actionsLimit: [rovConfigStore.power.actionsLimit],
  regulatorLimit: [rovConfigStore.power.regulatorLimit],
  minBatteryVoltage: rovConfigStore.power.minBatteryVoltage,
  maxBatteryVoltage: rovConfigStore.power.maxBatteryVoltage,
});

export const Power: Component = () => {
  const warning = createHighPowerWarning();
  const form = useAppForm(() => ({
    validators: { onChange: formSchema, onSubmit: formSchema },
    defaultValues: getDefaultFormValues(),
    onSubmit: ({ value }): Promise<void> =>
      warning.isConfirmed(value)
        ? saveRovConfigForm(form, value, {
            save: submitPowerSettings,
            readStored: getDefaultFormValues,
          }).finally(warning.settle)
        : Promise.resolve(),
  }));

  return (
    <form.AppForm>
      <form.Form>
        <PowerFields AppField={form.AppField} onSliderEnd={warning.handleSliderEnd} />
        <form.AutoSubmit debounce={500} />
      </form.Form>
      <HighPowerWarningDialog
        open={Boolean(warning.pendingField())}
        onConfirm={(): void => {
          warning.confirmHighPower(form);
        }}
        onCancel={(): void => {
          warning.cancelHighPower(form);
        }}
      />
    </form.AppForm>
  );
};
