import type { JSXElement } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverPositioner,
  PopoverTrigger,
  PopoverTitle,
} from '@manafishrov/ui/popover';
import { Link } from '@tanstack/solid-router';
import { Portal } from 'solid-js/web';
import HeartPulseIcon from '~icons/material-symbols/monitor-heart';

import {
  useReadingFreshness,
  type ReadingState,
} from '@/features/overlay/widgets/readingFreshness';
import { isTextEntryTarget } from '@/input/keyboard';
import * as m from '@/paraglide/messages';
import { capabilityStore, type ReadingDescriptor, type ReadingSample } from '@/stores/capabilities';
import { connectionStatusStore } from '@/stores/connectionStatus';
import { rovStatusStore } from '@/stores/rovStatus';

import { headerButtonSize } from './buttonSize';
import { getHealthSummary, type HealthSummary } from './healthSummary';
import { getMcuHealth, type McuHealth } from './mcuHealth';

const mcuHealthDescriptions: Record<McuHealth, () => string> = {
  disconnected: m.controls_system_health_mcu_disconnected,
  protocolFailed: m.controls_system_health_mcu_protocol_failed,
  initializing: m.controls_system_health_mcu_initializing,
  identityMissing: m.controls_system_health_mcu_identity_missing,
  ready: m.controls_system_health_mcu_ready,
};
const summaryLabels: Record<HealthSummary, () => string> = {
  offline: () => m.cockpit_offline(),
  checking: () => m.cockpit_health_waiting(),
  stale: () => m.cockpit_health_stale(),
  unavailable: () => m.cockpit_health_unavailable(),
  attention: () => m.cockpit_health_attention(),
  healthy: () => m.cockpit_health_healthy(),
};

type Tone = 'ok' | 'warning' | 'fault' | 'unknown';

/** One glance per system: a coloured dot, read out as a word for screen readers. */
const StatusDot = (props: { tone: Tone }): JSXElement => (
  <span class='health-dot' data-tone={props.tone} aria-hidden='true' />
);

const HealthItem = (props: { label: string; tone: Tone }): JSXElement => (
  <div class='flex min-h-6 items-center justify-between gap-3 text-[0.8125rem]'>
    <span>{props.label}</span>
    <StatusDot tone={props.tone} />
    <span class='sr-only'>
      {props.tone === 'ok' ? m.cockpit_health_ok() : m.cockpit_health_check()}
    </span>
  </div>
);

const mcuTones: Record<McuHealth, Tone> = {
  disconnected: 'fault',
  protocolFailed: 'warning',
  initializing: 'warning',
  identityMissing: 'warning',
  ready: 'ok',
};
const summaryTones: Record<HealthSummary, Tone> = {
  offline: 'unknown',
  checking: 'unknown',
  stale: 'warning',
  unavailable: 'warning',
  attention: 'warning',
  healthy: 'ok',
};

const HEALTH_READING_IDS = [
  'rov.health',
  'rov.thrusterControlReady',
  'rov.thrusterProtocolState',
  'rov.deviceInfo',
  'rov.piUndervoltage',
  'rov.escFirmwareUpdate',
];
const useHealthState = (): (() => ReadingState) => {
  const freshness = HEALTH_READING_IDS.map((id) =>
    useReadingFreshness(
      (): ReadingDescriptor | undefined =>
        capabilityStore.catalog.readings.find((item) => item.id === id),
      (): ReadingSample | undefined => capabilityStore.samples[id],
      () => false,
    ),
  );
  return () => {
    if (!capabilityStore.samples['rov.health']) {
      return 'empty';
    }
    const states = freshness.map((reading) => reading.state());
    return states.includes('stale')
      ? 'stale'
      : (states.find((state) => state !== 'ready') ?? 'ready');
  };
};

const useHealthShortcut = (toggle: () => void): void => {
  const onKey = (event: KeyboardEvent): void => {
    if (
      !isTextEntryTarget(event.target) &&
      (event.ctrlKey || event.metaKey) &&
      event.shiftKey &&
      event.key.toLowerCase() === 'h'
    ) {
      event.preventDefault();
      toggle();
    }
  };
  onMount(() => {
    globalThis.addEventListener('keydown', onKey);
    onCleanup(() => {
      globalThis.removeEventListener('keydown', onKey);
    });
  });
};

const health = (): McuHealth => getMcuHealth(rovStatusStore);

/** A fault says what is wrong and where to fix it; a healthy system is only a dot. */
const McuDetails = (props: { close: () => void }): JSXElement => (
  <>
    <HealthItem label={m.controls_system_health_mcu()} tone={mcuTones[health()]} />
    <Show when={health() !== 'ready'}>
      <p class='text-xs text-muted-foreground'>{mcuHealthDescriptions[health()]()}</p>
      <Link to='/settings/rov/mcu' class='health-recovery-link' onClick={props.close}>
        {m.cockpit_mcu_settings()}
      </Link>
    </Show>
  </>
);

const HealthDetails = (props: { close: () => void }): JSXElement => (
  <div class='space-y-1'>
    <HealthItem
      label={m.controls_system_health_imu()}
      tone={rovStatusStore.health.imuHealthy ? 'ok' : 'fault'}
    />
    <HealthItem
      label={m.controls_system_health_pressure_sensor()}
      tone={rovStatusStore.health.pressureSensorHealthy ? 'ok' : 'fault'}
    />
    <McuDetails close={props.close} />
    <Show when={rovStatusStore.piUndervoltage}>
      <p class='text-xs text-destructive'>{m.cockpit_undervoltage()}</p>
    </Show>
    <Show when={rovStatusStore.escFirmwareUpdate.recoveryRequired}>
      <Link to='/settings/rov/firmware' class='health-recovery-link' onClick={props.close}>
        {m.cockpit_esc_recovery()}
      </Link>
    </Show>
  </div>
);

const unavailableDescription = (summary: HealthSummary): string => {
  if (summary === 'checking') {
    return m.cockpit_health_waiting_description();
  }
  return summary === 'stale'
    ? m.cockpit_health_stale_description()
    : m.cockpit_health_unavailable_description();
};

const HealthUnavailable = (props: { close: () => void; summary: HealthSummary }): JSXElement => (
  <div class='space-y-2'>
    <p class='text-[0.8125rem]' role='status'>
      {unavailableDescription(props.summary)}
    </p>
    <Show when={props.summary !== 'checking'}>
      <Link class='health-recovery-link' to='/settings/app-connection' onClick={props.close}>
        {m.cockpit_connection_settings()}
      </Link>
    </Show>
  </div>
);

const HealthContent = (props: { close: () => void; summary: HealthSummary }): JSXElement => (
  <Portal>
    <PopoverPositioner>
      <PopoverContent class='max-h-[calc(100dvh-5rem)] w-56 max-w-[calc(100vw-1.5rem)] overflow-y-auto p-3'>
        <PopoverTitle class='mb-2 text-sm font-semibold'>
          {m.controls_system_health_title()}
        </PopoverTitle>
        <Show
          when={connectionStatusStore.isConnected}
          fallback={
            <div class='space-y-2'>
              <p class='text-[0.8125rem]'>{m.cockpit_control_recovery()}</p>
              <Link
                class='health-recovery-link'
                to='/settings/app-connection'
                onClick={props.close}
              >
                {m.cockpit_connection_settings()}
              </Link>
            </div>
          }
        >
          <Show
            when={props.summary === 'healthy' || props.summary === 'attention'}
            fallback={<HealthUnavailable close={props.close} summary={props.summary} />}
          >
            <HealthDetails close={props.close} />
          </Show>
        </Show>
      </PopoverContent>
    </PopoverPositioner>
  </Portal>
);

export const SystemHealthPopover = (props: { isMac: boolean }): JSXElement => {
  const [open, setOpen] = createSignal(false);
  const state = useHealthState();
  const summary = (): HealthSummary =>
    getHealthSummary(connectionStatusStore.isConnected, state(), rovStatusStore);

  useHealthShortcut(() => {
    setOpen((previous) => !previous);
  });
  return (
    <Popover
      open={open()}
      onOpenChange={(details) => {
        setOpen(details.open);
      }}
      positioning={{ placement: 'bottom-end' }}
    >
      <PopoverTrigger
        asChild={(trigger) => (
          <Button
            {...trigger()}
            size={headerButtonSize}
            variant='outline'
            class='header-action health-action'
            data-health={summary()}
            aria-label={`${m.controls_system_health_title()}: ${summaryLabels[summary()]()}`}
            title={`${m.controls_system_health_title()}: ${summaryLabels[summary()]()} (${props.isMac ? '⌘' : 'Ctrl'}+Shift+H)`}
          >
            <HeartPulseIcon aria-hidden='true' />
            <StatusDot tone={summaryTones[summary()]} />
          </Button>
        )}
      />
      <HealthContent
        summary={summary()}
        close={() => {
          setOpen(false);
        }}
      />
    </Popover>
  );
};
