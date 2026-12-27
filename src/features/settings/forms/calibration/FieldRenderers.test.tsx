// @vitest-environment happy-dom
import { useAppForm } from '@manafishrov/ui/form';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { NEGATIVE_ONE, ONE } from './constants';
import { AllocationField, DeadzoneField } from './FieldRenderers';
import { CALIBRATION_FORM_DEFAULT_VALUES, type FormValues } from './schema';

const STEP = 0.01;
const NEGATIVE_HALF = -0.5;

const host = document.createElement('div');
let dispose = (): void => {
  host.replaceChildren();
};

const readDefaults = (): FormValues => CALIBRATION_FORM_DEFAULT_VALUES;
let readValues = readDefaults;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.append(host);
});

afterEach(() => {
  dispose();
  vi.useRealTimers();
  readValues = readDefaults;
  host.replaceChildren();
  host.remove();
});

const renderMatrixFields = (): HTMLInputElement[] => {
  dispose = render(() => {
    const form = useAppForm(() => ({
      defaultValues: {
        ...CALIBRATION_FORM_DEFAULT_VALUES,
        nullspaceVectors: CALIBRATION_FORM_DEFAULT_VALUES.thrusterAllocation.slice(0, 1),
      },
    }));
    readValues = (): FormValues => form.state.values;
    return (
      <>
        <AllocationField
          form={form}
          rowIndex={0}
          columnIndex={0}
          minimumValue={NEGATIVE_ONE}
          maximumValue={ONE}
          stepValue={STEP}
        />
        <DeadzoneField
          form={form}
          rowIndex={0}
          columnIndex={0}
          minimumValue={NEGATIVE_ONE}
          maximumValue={ONE}
          stepValue={STEP}
        />
      </>
    );
  }, host);
  return [...host.querySelectorAll('input')];
};

const enterValue = (input: HTMLInputElement, value: string): Promise<unknown> => {
  input.focus();
  input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  return vi
    .advanceTimersByTimeAsync(0)
    .then(() => {
      input.select();
      const minus = new InputEvent('beforeinput', {
        data: '-',
        inputType: 'insertText',
        bubbles: true,
        cancelable: true,
      });
      expect(input.dispatchEvent(minus)).toBe(true);
      input.value = value;
      input.dispatchEvent(new InputEvent('input', { data: value, bubbles: true }));
      return vi.advanceTimersByTimeAsync(0);
    })
    .then(() => {
      input.blur();
      input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      return vi.advanceTimersByTimeAsync(0);
    });
};

const firstCell = (matrix: number[][]): number | undefined => matrix.flat()[0];

it('offers a minus key, accepts signed values and clamps out-of-range input', () => {
  const cells = renderMatrixFields();
  expect(cells.map((cell) => cell.getAttribute('inputmode'))).toEqual(['text', 'text']);
  const [allocation, nullspace] = cells;
  if (!allocation || !nullspace) {
    throw new Error('matrix inputs did not render');
  }
  return enterValue(allocation, '-0.5')
    .then(() => enterValue(nullspace, '-3'))
    .then(() => {
      expect(firstCell(readValues().thrusterAllocation)).toBe(NEGATIVE_HALF);
      expect(firstCell(readValues().nullspaceVectors)).toBe(NEGATIVE_ONE);
    });
});
