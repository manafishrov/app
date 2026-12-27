import { Button } from '@manafishrov/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@manafishrov/ui/card';
import { For, Show, type Component } from 'solid-js';

import { VersionBadge } from '@/components/VersionBadge';
import { SettingAnchor } from '@/features/settings/search/SettingAnchor';
import { ConfirmUpdateButton } from '@/features/update/ConfirmUpdateButton';
import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';
import { escChoices, escScan, setEscChoice, setEscScan, type EscSelection } from '@/stores/escScan';
import {
  isEscFirmwareUpdateRunning,
  needsEscRecovery,
  rovStatusStore,
  type EscFirmwareUpdate,
  type EscFirmwareVersions,
} from '@/stores/rovStatus';
import { flashEscFirmware, scanEscs } from '@/tauri';

import { EscBoardList } from './EscBoardList';
import { escRows, toSelection, type EscRow } from './escBoards';
import { EscFlashSelectedAction } from './EscFlashSelectedAction';

const getEscFirmwareVersions = (): EscFirmwareVersions =>
  rovStatusStore.deviceInfo.escFirmwareVersions;

// Empty ESC slots report no version; only connected ESCs must agree.
const getCommonEscFirmwareVersion = (): string | null => {
  const versions = getEscFirmwareVersions().filter((version) => version !== null);
  const [first = null] = versions;
  return first !== null && versions.every((version) => version === first) ? first : null;
};

const hasReportedEscFirmwareVersion = (): boolean =>
  getEscFirmwareVersions().some((version) => version !== null);

const ESC_SCAN_PERCENT = 10;
const ESC_UPDATE_STATUS_MESSAGES: Partial<Record<EscFirmwareUpdate['stage'], () => string>> = {
  awaitingTelemetry: m.general_rov_settings_esc_firmware_status_confirming,
  versionMismatch: m.general_rov_settings_esc_firmware_status_version_mismatch,
  unconfirmed: m.general_rov_settings_esc_firmware_status_unconfirmed,
};

// Firmware that can scan does so before the first upload, older firmware after it.
const isProbing = (update: EscFirmwareUpdate): boolean =>
  update.canScan === true
    ? update.stage === 'preflight'
    : update.stage === 'uploading' && update.progress === ESC_SCAN_PERCENT;

const getEscFirmwareUpdateStatus = (): string | null => {
  const update = rovStatusStore.escFirmwareUpdate;
  if (needsEscRecovery(update)) {
    const guidance = m.general_rov_settings_esc_firmware_status_recovery();
    return update.error === null ? guidance : `${update.error} ${guidance}`;
  }
  if (update.active && isProbing(update)) {
    return m.general_rov_settings_esc_firmware_status_scanning();
  }
  if (update.stage === 'failed') {
    return update.error;
  }
  const statusMessage = ESC_UPDATE_STATUS_MESSAGES[update.stage];
  return statusMessage ? statusMessage() : null;
};

const getEscFirmwareVersionStatus = (): string => {
  const updateStatus = getEscFirmwareUpdateStatus();
  if (updateStatus !== null) {
    return updateStatus;
  }
  if (!hasReportedEscFirmwareVersion()) {
    return rovStatusStore.deviceInfo.escFirmwareVersionStatus === 'notReported'
      ? m.general_rov_settings_esc_firmware_version_status_not_reported()
      : m.general_rov_settings_esc_firmware_version_status_waiting();
  }
  return getCommonEscFirmwareVersion() === null
    ? m.general_rov_settings_esc_firmware_version_status_mixed()
    : m.general_rov_settings_esc_firmware_version_status_all();
};

const handleFlashEscFirmware = (selection: EscSelection | null): Promise<void> =>
  flashEscFirmware(selection).catch((error: unknown): never => {
    logError('Failed to flash ESC firmware:', error);
    throw error;
  });

/** For ROV firmware that cannot tell boards apart. */
const EscFirmwareFlashAction: Component = () => (
  <span>
    <ConfirmUpdateButton
      buttonLabel={
        needsEscRecovery(rovStatusStore.escFirmwareUpdate)
          ? m.general_rov_settings_esc_firmware_retry_button()
          : m.general_rov_settings_esc_firmware_flash_button()
      }
      confirmLabel={m.general_rov_settings_esc_firmware_flash_confirm_action()}
      title={m.general_rov_settings_esc_firmware_flash_confirm_title()}
      description={<p>{m.general_rov_settings_esc_firmware_flash_confirm_description()}</p>}
      pendingDescription={m.general_rov_settings_esc_firmware_flash_pending()}
      disabled={isEscFirmwareUpdateRunning(rovStatusStore.escFirmwareUpdate)}
      onConfirm={() => handleFlashEscFirmware(null)}
    />
  </span>
);

/** One version when every controller agrees, otherwise each controller's own. */
const EscFirmwareVersionBadges: Component = () => (
  <Show
    when={getCommonEscFirmwareVersion()}
    fallback={
      <Show
        when={hasReportedEscFirmwareVersion()}
        fallback={<VersionBadge version={m.common_not_available()} />}
      >
        <div class='flex flex-wrap gap-2'>
          <For each={getEscFirmwareVersions()}>
            {(version, index) => (
              <VersionBadge version={version ?? m.common_not_available()} class='normal-case'>
                {m.general_rov_settings_esc_firmware_version_item({
                  esc: index() + 1,
                  version: version === null ? m.common_not_available() : `v${version}`,
                })}
              </VersionBadge>
            )}
          </For>
        </div>
      </Show>
    }
  >
    {(version) => <VersionBadge version={version()} />}
  </Show>
);

const handleScanEscs = (): void => {
  scanEscs().catch((error: unknown) => {
    logError('Failed to check the ESCs:', error);
  });
};

const EscCheckButton: Component<{ again: boolean }> = (props) => (
  <Button
    type='button'
    variant={props.again ? 'outline' : 'default'}
    disabled={isEscFirmwareUpdateRunning(rovStatusStore.escFirmwareUpdate)}
    onClick={handleScanEscs}
  >
    {props.again
      ? m.general_rov_settings_esc_firmware_check_again_button()
      : m.general_rov_settings_esc_firmware_check_button()}
  </Button>
);

const EscFirmwareStatus: Component = () => (
  <div class='flex flex-wrap items-center gap-3'>
    <EscFirmwareVersionBadges />
    <p class='text-sm text-muted-foreground'>{getEscFirmwareVersionStatus()}</p>
    <Show
      when={rovStatusStore.escFirmwareUpdate.active && !isProbing(rovStatusStore.escFirmwareUpdate)}
    >
      <p class='text-sm text-muted-foreground'>
        {m.general_rov_settings_esc_firmware_flash_progress({
          percent: rovStatusStore.escFirmwareUpdate.progress,
        })}
      </p>
    </Show>
  </div>
);

const handleFlashSelectedEscs = (): Promise<void> => {
  const scan = escScan();
  // What was found is out of date once the flash starts.
  return scan
    ? handleFlashEscFirmware(toSelection(scan, escChoices())).then(() => {
        setEscScan(null);
      })
    : Promise.resolve();
};

const isUpdateRunning = (): boolean => isEscFirmwareUpdateRunning(rovStatusStore.escFirmwareUpdate);

const canScan = (): boolean => rovStatusStore.escFirmwareUpdate.canScan === true;

const EscActions: Component<{ rows: EscRow[] }> = (props) => (
  <Show when={canScan()} fallback={<EscFirmwareFlashAction />}>
    <EscCheckButton again={escScan() !== null} />
    <Show when={escScan()}>
      <EscFlashSelectedAction
        rows={props.rows}
        disabled={isUpdateRunning()}
        onFlash={handleFlashSelectedEscs}
      />
    </Show>
  </Show>
);

const EscBoards: Component<{ rows: EscRow[] }> = (props) => (
  <Show
    when={escScan()}
    fallback={
      <p class='text-sm text-muted-foreground'>
        {m.general_rov_settings_esc_firmware_check_hint()}
      </p>
    }
  >
    {(scan) => (
      <EscBoardList
        rows={props.rows}
        version={scan().version}
        disabled={isUpdateRunning()}
        onChoice={(row, choice) => {
          setEscChoice(row.key, choice);
        }}
      />
    )}
  </Show>
);

export const EscFirmwareVersionCard: Component = () => {
  const rows = createMemo((): EscRow[] => {
    const scan = escScan();
    return scan ? escRows(scan, escChoices()) : [];
  });

  return (
    <SettingAnchor id='firmware.esc'>
      <Card class='my-8'>
        <CardHeader>
          <CardTitle>{m.general_rov_settings_esc_firmware_version_title()}</CardTitle>
          <CardDescription>
            {m.general_rov_settings_esc_firmware_version_description()}
          </CardDescription>
          <CardAction class='flex flex-wrap justify-end gap-2'>
            <EscActions rows={rows()} />
          </CardAction>
        </CardHeader>
        <CardContent class='flex flex-col gap-4'>
          <EscFirmwareStatus />
          <Show when={canScan()}>
            <EscBoards rows={rows()} />
          </Show>
        </CardContent>
      </Card>
    </SettingAnchor>
  );
};
