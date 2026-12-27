import type { Component } from 'solid-js';

import {
  Checkbox,
  CheckboxControl,
  CheckboxIndicator,
  CheckboxLabel,
} from '@manafishrov/ui/checkbox';

import { ConfirmUpdateButton } from '@/features/update/ConfirmUpdateButton';
import * as m from '@/paraglide/messages';

import { formatEscs, imageLabel, type EscRow } from './escBoards';

const flashLabel = (count: number): string =>
  count === 1
    ? m.general_rov_settings_esc_firmware_flash_selected_button_one()
    : m.general_rov_settings_esc_firmware_flash_selected_button({ count });

/** What the operator must know about a selected board, unless it is a tested one. */
const rowWarning = (row: EscRow): string | null => {
  if (!row.image || (row.image.tested && !row.unverified)) {
    return null;
  }
  const details = { name: imageLabel(row.image), escs: formatEscs(row.escs) };
  return row.unverified
    ? m.general_rov_settings_esc_firmware_confirm_chosen(details)
    : m.general_rov_settings_esc_firmware_confirm_untested(details);
};

const ConfirmDescription: Component<{
  rows: EscRow[];
  needsCheck: boolean;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}> = (props) => (
  <>
    <For each={props.rows}>
      {(row) => (
        <Show when={rowWarning(row)}>
          {(warning) => <p class='text-foreground'>{warning()}</p>}
        </Show>
      )}
    </For>
    <p>{m.general_rov_settings_esc_firmware_confirm_description()}</p>
    <Show when={props.needsCheck}>
      <Checkbox
        checked={props.checked}
        onCheckedChange={(details) => {
          props.onCheckedChange(details.checked === true);
        }}
      >
        <CheckboxControl>
          <CheckboxIndicator />
        </CheckboxControl>
        <CheckboxLabel>{m.general_rov_settings_esc_firmware_confirm_checked()}</CheckboxLabel>
      </Checkbox>
    </Show>
  </>
);

export const EscFlashSelectedAction: Component<{
  rows: EscRow[];
  disabled: boolean;
  onFlash: () => Promise<void>;
}> = (props) => {
  const [checked, setChecked] = createSignal(false);
  const selected = (): EscRow[] => props.rows.filter((row) => row.selected);
  const count = (): number => selected().flatMap((row) => row.escs).length;
  const needsCheck = (): boolean => selected().some((row) => row.unverified);

  return (
    <ConfirmUpdateButton
      buttonLabel={flashLabel(count())}
      confirmLabel={flashLabel(count())}
      title={m.general_rov_settings_esc_firmware_flash_confirm_title_selected()}
      description={
        <ConfirmDescription
          rows={selected()}
          needsCheck={needsCheck()}
          checked={checked()}
          onCheckedChange={setChecked}
        />
      }
      pendingDescription={m.general_rov_settings_esc_firmware_flash_pending()}
      disabled={props.disabled || count() === 0}
      confirmDisabled={needsCheck() && !checked()}
      onOpen={() => {
        setChecked(false);
      }}
      onConfirm={props.onFlash}
    />
  );
};
