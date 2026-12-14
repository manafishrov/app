// @vitest-environment happy-dom
import { useAppForm } from '@manafishrov/ui/form';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { AxisFieldset } from './AxisFieldset';
import { REGULATOR_FORM_DEFAULT_VALUES } from './schema';

const host = document.createElement('div');
let dispose = (): void => {
  host.replaceChildren();
};

beforeEach(() => {
  document.body.append(host);
});

afterEach(() => {
  dispose();
  host.replaceChildren();
  host.remove();
});

it('keeps the numeric keypad on unsigned PID gains', () => {
  dispose = render(() => {
    const form = useAppForm(() => ({ defaultValues: REGULATOR_FORM_DEFAULT_VALUES }));
    return (
      <AxisFieldset
        form={form}
        title='Pitch'
        description=''
        axisName='pitch'
        defaultKp={0}
        defaultKi={0}
        defaultKd={0}
      />
    );
  }, host);
  const gains = [...host.querySelectorAll('input[role="spinbutton"]')];
  expect(gains.map((gain) => gain.getAttribute('inputmode'))).toEqual([
    'decimal',
    'decimal',
    'decimal',
  ]);
});
