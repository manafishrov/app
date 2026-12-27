import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  AlertDialogPositioner,
  AlertDialogTitle,
} from '@manafishrov/ui/alert-dialog';
import { Button } from '@manafishrov/ui/button';
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from '@manafishrov/ui/progress';
import {
  Show,
  createEffect,
  createMemo,
  createSignal,
  type Accessor,
  type Component,
} from 'solid-js';
import { Portal } from 'solid-js/web';

import { LegacyNotice } from '@/features/compatibility/CompatibilityText';
import { ConfirmUpdateButton } from '@/features/update/ConfirmUpdateButton';
import { leavesLegacyFirmware } from '@/lib/compatibility';
import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';
import { configStore } from '@/stores/config';
import { rovConfigStore } from '@/stores/rovConfig';
import {
  PipelineStatus,
  isPipelineRunning,
  sdFlashStore,
  type VersionEntryState,
} from '@/stores/sdFlash';
import { cancelFirmwareFlash, startFirmwareFlash } from '@/tauri';

const BYTES_PER_MB = 1_000_000;
const PERCENT_FULL = 100;

const isFlashing = (): boolean =>
  sdFlashStore.flash.status === PipelineStatus.flashing ||
  sdFlashStore.flash.status === PipelineStatus.flashingVerifying;

const isPreparing = (): boolean => sdFlashStore.flash.status === PipelineStatus.preparing;

const isIndeterminate = (): boolean =>
  isPreparing() ||
  sdFlashStore.flash.status === PipelineStatus.fetchingManifest ||
  sdFlashStore.flash.status === PipelineStatus.checkingImage ||
  sdFlashStore.flash.status === PipelineStatus.verifying;

const staticPipelineLabel = (status: string): string | undefined => {
  if (status === PipelineStatus.fetchingManifest || status === PipelineStatus.checkingImage) {
    return m.sd_flash_check_image();
  }
  if (status === PipelineStatus.preparing) {
    return m.sd_flash_preparing();
  }

  if (status === PipelineStatus.verifying) {
    return m.sd_flash_verifying_signature();
  }

  if (status === PipelineStatus.flashingVerifying) {
    return m.firmware_update_status_flashing_verifying();
  }

  return;
};

const pipelineLabel = (): string => {
  const { status, activeVersion } = sdFlashStore.flash;
  const staticLabel = staticPipelineLabel(status);
  if (typeof staticLabel === 'string') {
    return staticLabel;
  }

  const version = activeVersion ?? '';
  if (status === PipelineStatus.downloading) {
    return m.sd_flash_downloading_version({ version });
  }
  return m.sd_flash_flashing_version({ version });
};

const pipelinePercent = (): number | undefined => {
  if (isIndeterminate()) {
    return;
  }
  if (isFlashing()) {
    const { bytesWritten, totalBytes } = sdFlashStore.flash;
    if (totalBytes === 0) {
      return 0;
    }
    return Math.min(PERCENT_FULL, Math.round((bytesWritten / totalBytes) * PERCENT_FULL));
  }
  return sdFlashStore.flash.downloadPercent ?? 0;
};

const PipelineProgress: Component = () => (
  <div class='flex flex-col gap-3'>
    <Progress value={pipelinePercent()}>
      <div class='flex items-center justify-between'>
        <ProgressLabel>{pipelineLabel()}</ProgressLabel>
        <Show when={!isIndeterminate()}>
          <ProgressValue />
        </Show>
      </div>
      <ProgressTrack>
        <ProgressIndicator />
      </ProgressTrack>
    </Progress>
    <Show when={isFlashing() && sdFlashStore.flash.status !== PipelineStatus.flashingVerifying}>
      <p class='text-xs text-muted-foreground tabular-nums'>
        {((sdFlashStore.flash.bytesPerSecond ?? 0) / BYTES_PER_MB).toFixed(1)} MB/s
      </p>
    </Show>
    <Button
      variant='outline'
      size='sm'
      class='ml-auto'
      onClick={(): void => {
        cancelFirmwareFlash().catch(logError);
      }}
    >
      {m.firmware_update_button_cancel_flash()}
    </Button>
  </div>
);

const FlashSuccessAlertDialog: Component<{
  open: boolean;
  onClose: () => void;
}> = (props) => (
  <AlertDialog
    open={props.open}
    onOpenChange={(details): void => {
      if (!details.open) {
        props.onClose();
      }
    }}
  >
    <Portal>
      <AlertDialogOverlay class='rounded-2xl' />
      <AlertDialogPositioner>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{m.sd_flash_success_title()}</AlertDialogTitle>
            <AlertDialogDescription>{m.sd_flash_flash_status_flashed()}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={props.onClose}>{m.common_ok()}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialogPositioner>
    </Portal>
  </AlertDialog>
);

const getButtonText = (entry?: VersionEntryState): string => {
  if (isPipelineRunning()) {
    return m.sd_flash_action_flashing();
  }
  if (!entry) {
    return m.sd_flash_action_select_firmware_first();
  }
  if (!sdFlashStore.selectedDrive) {
    return m.sd_flash_action_select_sd_card_first();
  }
  return m.sd_flash_action_ready();
};

const useFlashState = (
  getVersion: () => string | undefined,
): { buttonText: Accessor<string>; canFlash: Accessor<boolean> } => {
  const selectedEntry = createMemo<VersionEntryState | undefined>(() => {
    const version = getVersion();
    if (typeof version !== 'string') {
      return;
    }
    return sdFlashStore.versions.find((entry) => entry.version === version);
  });

  const canFlash = createMemo(() => {
    const entry = selectedEntry();
    return Boolean(entry) && Boolean(sdFlashStore.selectedDrive) && !isPipelineRunning();
  });

  return { canFlash, buttonText: createMemo(() => getButtonText(selectedEntry())) };
};

const FlashConfirmDescription: Component<{ version: string }> = (props) => (
  <div class='space-y-2'>
    <p>{m.sd_flash_confirm_data_loss()}</p>
    <p>{m.sd_flash_confirm_config_replaced()}</p>
    <LegacyNotice
      when={leavesLegacyFirmware(
        configStore.appVersion,
        rovConfigStore.firmwareVersion,
        props.version,
      )}
    />
  </div>
);

const FlashRecovery: Component = () => (
  <Show
    when={
      sdFlashStore.flash.status === PipelineStatus.error ||
      sdFlashStore.flash.status === PipelineStatus.cancelled
    }
  >
    <div role='alert' class='space-y-2 text-sm'>
      <p>{sdFlashStore.flash.error ?? m.sd_flash_flash_status_cancelled()}</p>
      <p>{m.sd_flash_recovery()}</p>
    </div>
  </Show>
);

export const FlashAction: Component<{
  selectedVersion: string | undefined;
}> = (props) => {
  const { canFlash, buttonText } = useFlashState(() => props.selectedVersion);
  const [showSuccess, setShowSuccess] = createSignal(false);

  createEffect(() => {
    if (sdFlashStore.flash.status === PipelineStatus.flashed) {
      setShowSuccess(true);
    }
  });

  return (
    <div class='flex flex-col gap-4'>
      <Show when={isPipelineRunning()}>
        <PipelineProgress />
      </Show>

      <Show when={!isPipelineRunning()}>
        <FlashRecovery />
        <ConfirmUpdateButton
          buttonLabel={buttonText()}
          confirmLabel={m.sd_flash_action_ready()}
          disabled={!canFlash()}
          title={m.sd_flash_confirm_title()}
          description={<FlashConfirmDescription version={props.selectedVersion ?? ''} />}
          onConfirm={() => {
            const version = props.selectedVersion;
            if (typeof version !== 'string') {
              return;
            }
            return startFirmwareFlash(version);
          }}
        />
      </Show>

      <FlashSuccessAlertDialog
        open={showSuccess()}
        onClose={(): void => {
          setShowSuccess(false);
        }}
      />
    </div>
  );
};
