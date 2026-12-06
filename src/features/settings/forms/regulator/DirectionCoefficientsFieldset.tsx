import { FieldLegend, Fieldset } from '@manafishrov/ui/field';
import { withForm } from '@manafishrov/ui/form';

import { SettingAnchor } from '@/features/settings/search/SettingAnchor';
import * as m from '@/paraglide/messages';

import { MAX_PID_VALUE } from './constants';
import { REGULATOR_FORM_DEFAULT_VALUES } from './schema';
import { SectionResetButton } from './SectionResetButton';

type DirectionName = 'surge' | 'heave' | 'sway';
type DirectionFieldProps = {
  name: DirectionName;
  label: string;
  description: string;
};

const DEFAULT_DIRECTION_FIELD_PROPS: DirectionFieldProps = {
  name: 'surge',
  label: '',
  description: '',
};

const DIRECTIONS: readonly DirectionName[] = ['surge', 'heave', 'sway'];

const DirectionField = withForm({
  defaultValues: REGULATOR_FORM_DEFAULT_VALUES,
  props: DEFAULT_DIRECTION_FIELD_PROPS,
  render: (props) => (
    <SettingAnchor id={`regulator.${props.name}` as const}>
      <props.form.AppField name={props.name}>
        {(field) => (
          <field.NumberInputField
            label={props.label}
            description={props.description}
            min={0}
            max={MAX_PID_VALUE}
            step={1}
          />
        )}
      </props.form.AppField>
    </SettingAnchor>
  ),
});

const DirectionReset = withForm({
  defaultValues: REGULATOR_FORM_DEFAULT_VALUES,
  props: {},
  render: (props) => {
    const values = props.form.useSelector((state) => state.values);
    const isDefault = (): boolean =>
      DIRECTIONS.every((name) => values()[name] === REGULATOR_FORM_DEFAULT_VALUES[name]);
    return (
      <SectionResetButton
        section={m.regulator_direction_coefficients_title()}
        isDefault={isDefault()}
        onReset={() => {
          for (const name of DIRECTIONS) {
            props.form.setFieldValue(name, REGULATOR_FORM_DEFAULT_VALUES[name]);
          }
        }}
      />
    );
  },
});

export const DirectionCoefficientsFieldset = withForm({
  defaultValues: REGULATOR_FORM_DEFAULT_VALUES,
  props: {},
  render: (props) => (
    // A fieldset positions children below its legend, so the wrapper anchors the reset to the heading.
    <SettingAnchor id='regulator.directionCoefficients' class='relative'>
      <DirectionReset form={props.form} />
      <Fieldset>
        <FieldLegend>{m.regulator_direction_coefficients_title()}</FieldLegend>
        <p class='mb-4 text-sm text-muted-foreground'>
          {m.regulator_direction_coefficients_description()}
        </p>
        <div class='grid max-w-lg grid-cols-3 gap-3'>
          <DirectionField
            form={props.form}
            name='surge'
            label={m.regulator_direction_coefficients_surge()}
            description={m.calibration_thruster_allocation_surge_tooltip()}
          />
          <DirectionField
            form={props.form}
            name='heave'
            label={m.regulator_direction_coefficients_heave()}
            description={m.calibration_thruster_allocation_heave_tooltip()}
          />
          <DirectionField
            form={props.form}
            name='sway'
            label={m.regulator_direction_coefficients_sway()}
            description={m.calibration_thruster_allocation_sway_tooltip()}
          />
        </div>
      </Fieldset>
    </SettingAnchor>
  ),
});
