import type { ComponentProps, JSX } from 'solid-js';

import { FieldLegend, Fieldset } from '@manafishrov/ui/field';
import { withForm } from '@manafishrov/ui/form';

import { SettingAnchor } from '@/features/settings/search/SettingAnchor';
import * as m from '@/paraglide/messages';

import { DEPTH_RATE_STEP, MAX_DEPTH_RATE, MAX_PID_VALUE, MAX_TURN_RATE } from './constants';
import { REGULATOR_FORM_DEFAULT_VALUES } from './schema';
import { SectionResetButton } from './SectionResetButton';

type AxisName = 'pitch' | 'yaw' | 'roll' | 'depth';
type AxisNumberKey = 'kp' | 'ki' | 'kd';

type AxisNumberFieldProps = {
  axisName: AxisName;
  fieldName: AxisNumberKey;
  label: string;
};

type AxisRateFieldProps = {
  axisName: AxisName;
};

type AxisFieldsetProps = {
  title: string;
  description: string;
  axisName: AxisName;
  defaultKp: number;
  defaultKi: number;
  defaultKd: number;
};

const AXIS_NUMBER_FIELD_DEFAULT_PROPS: AxisNumberFieldProps = {
  axisName: 'pitch',
  fieldName: 'kp',
  label: '',
};

const AXIS_RATE_CONFIG: Record<
  AxisName,
  { label: () => string; description: () => string; max: number; unit: string }
> = {
  pitch: {
    label: m.regulator_pid_pitch_rate_label,
    description: m.regulator_pid_pitch_rate_description,
    max: MAX_TURN_RATE,
    unit: '°/s',
  },
  roll: {
    label: m.regulator_pid_roll_rate_label,
    description: m.regulator_pid_roll_rate_description,
    max: MAX_TURN_RATE,
    unit: '°/s',
  },
  yaw: {
    label: m.regulator_pid_yaw_rate_label,
    description: m.regulator_pid_yaw_rate_description,
    max: MAX_TURN_RATE,
    unit: '°/s',
  },
  depth: {
    label: m.regulator_pid_depth_rate_label,
    description: m.regulator_pid_depth_rate_description,
    max: MAX_DEPTH_RATE,
    unit: 'm/s',
  },
};

const AXIS_RATE_FIELD_DEFAULT_PROPS: AxisRateFieldProps = {
  axisName: 'pitch',
};

const AXIS_FIELDSET_DEFAULT_PROPS: AxisFieldsetProps = {
  title: '',
  description: '',
  axisName: 'pitch',
  defaultKp: 0,
  defaultKi: 0,
  defaultKd: 0,
};

const AxisNumberField = withForm({
  defaultValues: REGULATOR_FORM_DEFAULT_VALUES,
  props: AXIS_NUMBER_FIELD_DEFAULT_PROPS,
  render: (props) => (
    <SettingAnchor id={`regulator.${props.axisName}.${props.fieldName}` as const}>
      <props.form.AppField name={`${props.axisName}.${props.fieldName}`}>
        {(field) => (
          <field.NumberInputField label={props.label} min={0} max={MAX_PID_VALUE} step={1} />
        )}
      </props.form.AppField>
    </SettingAnchor>
  ),
});

const renderAxisNumberField = (
  props: Pick<ComponentProps<typeof AxisNumberField>, 'form'> & Pick<AxisFieldsetProps, 'axisName'>,
  fieldName: AxisNumberKey,
  label: string,
): JSX.Element => (
  <AxisNumberField
    form={props.form}
    axisName={props.axisName}
    fieldName={fieldName}
    label={label}
  />
);

const AxisRateField = withForm({
  defaultValues: REGULATOR_FORM_DEFAULT_VALUES,
  props: AXIS_RATE_FIELD_DEFAULT_PROPS,
  render: (props) => {
    const config = AXIS_RATE_CONFIG[props.axisName];
    return (
      <SettingAnchor id={`regulator.${props.axisName}.rate` as const}>
        <props.form.AppField name={`${props.axisName}.rate`}>
          {(field) => (
            <field.SliderField
              class={`[&_[data-scope=slider][data-part=value-text]::after]:content-["${config.unit}"]`}
              label={config.label()}
              description={config.description()}
              min={0}
              max={config.max}
              step={props.axisName === 'depth' ? DEPTH_RATE_STEP : 1}
            />
          )}
        </props.form.AppField>
      </SettingAnchor>
    );
  },
});

const AxisReset = withForm({
  defaultValues: REGULATOR_FORM_DEFAULT_VALUES,
  props: AXIS_FIELDSET_DEFAULT_PROPS,
  render: (props) => {
    const values = props.form.useSelector((state) => state.values[props.axisName]);
    const isDefault = (): boolean =>
      values().kp === props.defaultKp &&
      values().ki === props.defaultKi &&
      values().kd === props.defaultKd;
    return (
      <SectionResetButton
        section={props.title}
        isDefault={isDefault()}
        onReset={() => {
          props.form.setFieldValue(`${props.axisName}.kp`, props.defaultKp);
          props.form.setFieldValue(`${props.axisName}.ki`, props.defaultKi);
          props.form.setFieldValue(`${props.axisName}.kd`, props.defaultKd);
        }}
      />
    );
  },
});

export const AxisFieldset = withForm({
  defaultValues: REGULATOR_FORM_DEFAULT_VALUES,
  props: AXIS_FIELDSET_DEFAULT_PROPS,
  render: (props) => (
    // A fieldset positions children below its legend, so the wrapper anchors the reset to the heading.
    <SettingAnchor id={`regulator.${props.axisName}` as const} class='relative'>
      <AxisReset
        form={props.form}
        title={props.title}
        description={props.description}
        axisName={props.axisName}
        defaultKp={props.defaultKp}
        defaultKi={props.defaultKi}
        defaultKd={props.defaultKd}
      />
      <Fieldset>
        <FieldLegend>{props.title}</FieldLegend>
        <p class='mb-4 text-sm text-muted-foreground'>{props.description}</p>
        <div class='space-y-4'>
          <div class='grid max-w-lg grid-cols-3 gap-3'>
            {renderAxisNumberField(props, 'kp', m.regulator_pid_kp())}
            {renderAxisNumberField(props, 'ki', m.regulator_pid_ki())}
            {renderAxisNumberField(props, 'kd', m.regulator_pid_kd())}
          </div>
          <AxisRateField form={props.form} axisName={props.axisName} />
        </div>
      </Fieldset>
    </SettingAnchor>
  ),
});
