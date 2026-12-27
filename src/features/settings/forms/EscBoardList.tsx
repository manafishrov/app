import type { Component } from 'solid-js';

import { Badge } from '@manafishrov/ui/badge';
import { Button } from '@manafishrov/ui/button';
import { Checkbox, CheckboxControl, CheckboxIndicator } from '@manafishrov/ui/checkbox';

import type { EscChoice } from '@/stores/escScan';

import * as m from '@/paraglide/messages';
import { rovStatusStore } from '@/stores/rovStatus';

import { canSeparate, formatEscs, imageLabel, type EscRow } from './escBoards';
import { EscImagePicker } from './EscImagePicker';
import { CAUTION_CLASS, EscTestedBadge } from './EscTestedBadge';

const isUnsupported = (row: EscRow): boolean =>
  row.state === 'unsupported' || row.options.length === 0;

const rowName = (row: EscRow): string => {
  if (row.image) {
    return imageLabel(row.image);
  }
  if (row.state === 'absent') {
    return m.general_rov_settings_esc_firmware_board_absent();
  }
  return isUnsupported(row)
    ? m.general_rov_settings_esc_firmware_board_unsupported()
    : m.general_rov_settings_esc_firmware_board_not_detected();
};

const rowTitle = (row: EscRow): string =>
  m.general_rov_settings_esc_firmware_board_title({
    escs: formatEscs(row.escs),
    name: rowName(row),
  });

/** The version all these ESCs report, if they do. */
const installedVersion = (row: EscRow): string | null => {
  const versions = row.escs.map(
    (esc) => rovStatusStore.deviceInfo.escFirmwareVersions[esc - 1] ?? null,
  );
  const [first = null] = versions;
  return versions.every((version) => version === first) ? first : null;
};

const missingImageHint = (row: EscRow): string => {
  if (row.state === 'absent') {
    return m.general_rov_settings_esc_firmware_board_absent_hint();
  }
  if (isUnsupported(row)) {
    return m.general_rov_settings_esc_firmware_board_unsupported_hint();
  }
  return row.reported === null
    ? m.general_rov_settings_esc_firmware_board_not_detected_hint()
    : m.general_rov_settings_esc_firmware_board_unknown_hint({ reported: row.reported });
};

const rowHint = (row: EscRow, version: string): string => {
  if (!row.image) {
    return missingImageHint(row);
  }
  const installed = installedVersion(row);
  return installed === null
    ? m.general_rov_settings_esc_firmware_board_installs({ version })
    : m.general_rov_settings_esc_firmware_board_updates({ installed, version });
};

const EscRowBadge: Component<{ row: EscRow }> = (props) => (
  <Show when={props.row.image}>
    {(image) => (
      <Show when={props.row.chosenByHand} fallback={<EscTestedBadge tested={image().tested} />}>
        <Badge class={CAUTION_CLASS}>{m.general_rov_settings_esc_firmware_badge_chosen()}</Badge>
      </Show>
    )}
  </Show>
);

type EscRowProps = {
  row: EscRow;
  version: string;
  disabled: boolean;
  onChoice: (choice: EscChoice) => void;
};

const EscRowCheckbox: Component<EscRowProps> = (props) => (
  <Checkbox
    class='h-fit'
    checked={props.row.selected}
    disabled={props.disabled || props.row.image === null}
    onCheckedChange={(details) => {
      props.onChoice({ selected: details.checked === true });
    }}
  >
    <CheckboxControl aria-label={rowTitle(props.row)}>
      <CheckboxIndicator />
    </CheckboxControl>
  </Checkbox>
);

const EscBoardRow: Component<EscRowProps> = (props) => (
  <li class='flex gap-3 border-t py-3 last:pb-0'>
    <EscRowCheckbox {...props} />
    <div class='flex min-w-0 flex-1 flex-col gap-2'>
      <div class='flex flex-wrap items-start justify-between gap-x-3 gap-y-1'>
        <div class='min-w-0'>
          <p class='text-sm font-medium break-words'>{rowTitle(props.row)}</p>
          <p class='text-sm text-muted-foreground'>{rowHint(props.row, props.version)}</p>
        </div>
        <EscRowBadge row={props.row} />
      </div>
      <Show when={props.row.options.length > 0}>
        <EscImagePicker
          escs={formatEscs(props.row.escs)}
          images={props.row.options}
          value={props.row.image}
          disabled={props.disabled}
          onChange={(image) => {
            props.onChoice({ image, selected: true });
          }}
        />
      </Show>
      <Show when={canSeparate(props.row)}>
        <Button
          type='button'
          variant='link'
          size='sm'
          class='w-fit px-0'
          disabled={props.disabled}
          onClick={() => {
            props.onChoice({ separate: true });
          }}
        >
          {m.general_rov_settings_esc_firmware_choose_separately()}
        </Button>
      </Show>
    </div>
  </li>
);

export const EscBoardList: Component<{
  rows: EscRow[];
  version: string;
  disabled: boolean;
  onChoice: (row: EscRow, choice: EscChoice) => void;
}> = (props) => (
  <ul class='flex flex-col'>
    {/* Rows are rebuilt on every choice. Index keeps their elements, and so the focus. */}
    <Index each={props.rows}>
      {(row) => (
        <EscBoardRow
          row={row()}
          version={props.version}
          disabled={props.disabled}
          onChoice={(choice) => {
            props.onChoice(row(), choice);
          }}
        />
      )}
    </Index>
  </ul>
);
