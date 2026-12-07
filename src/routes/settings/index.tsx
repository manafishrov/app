import { Button } from '@manafishrov/ui/button';
import {
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipPositioner,
  TooltipTrigger,
} from '@manafishrov/ui/tooltip';
import { H1, P } from '@manafishrov/ui/typography';
import { createFileRoute } from '@tanstack/solid-router';
import { Show, createSignal, type Component } from 'solid-js';
import ExpandMoreIcon from '~icons/material-symbols/expand-more';
import RefreshIcon from '~icons/material-symbols/refresh';

import { VersionBadge } from '@/components/VersionBadge';
import { LegacyNotice } from '@/features/compatibility/CompatibilityText';
import { General } from '@/features/settings/forms/General';
import { SettingAnchor } from '@/features/settings/search/SettingAnchor';
import { AppVersionList } from '@/features/update/AppVersionList';
import { ConfirmUpdateButton } from '@/features/update/ConfirmUpdateButton';
import { ReleaseNotes } from '@/features/update/ReleaseNotes';
import { leavesLegacyApp } from '@/lib/compatibility';
import { logError } from '@/lib/log';
import { isAndroid, isIOS } from '@/lib/platform';
import * as m from '@/paraglide/messages';
import { configStore } from '@/stores/config';
import { ReleasesStatus, updatesStore } from '@/stores/updates';
import { checkForAppUpdates, installAppUpdate, isUpdaterEnabled, loadAppReleases } from '@/tauri';

const createAppUpdateStatusMessage = (): string => {
  switch (updatesStore.app.status) {
    case 'idle':
    case 'checking': {
      return m.general_settings_app_update_status_checking();
    }
    case 'installing': {
      return m.general_settings_app_update_status_installing();
    }
    case 'available': {
      return m.general_settings_app_update_status_available({
        version: updatesStore.app.latestVersion ?? m.common_not_available(),
      });
    }
    case 'upToDate':
    case 'readyToRestart': {
      return updatesStore.app.status === 'readyToRestart'
        ? m.general_settings_app_update_status_ready_to_restart()
        : m.general_settings_app_update_status_up_to_date();
    }
    case 'error': {
      return updatesStore.app.error ?? m.general_settings_app_update_check_failed();
    }
    default: {
      return m.general_settings_app_update_check_failed();
    }
  }
};

const appVersionStatusMessage = (): string => {
  if (isUpdaterEnabled) {
    return createAppUpdateStatusMessage();
  }
  if (isIOS) {
    return m.general_settings_app_update_ios();
  }
  return isAndroid
    ? m.general_settings_app_update_android()
    : m.general_settings_app_update_managed_externally();
};

const AppUpdateActions: Component = () => (
  <div class='flex flex-wrap gap-2'>
    <Button
      variant='outline'
      disabled={updatesStore.app.status === 'checking'}
      onClick={(): void => {
        checkForAppUpdates().catch(logError);
      }}
    >
      {updatesStore.app.status === 'checking'
        ? m.general_settings_app_update_status_checking()
        : m.common_check_for_updates()}
    </Button>
    <ConfirmUpdateButton
      buttonLabel={m.general_settings_app_update_button()}
      confirmLabel={m.general_settings_app_update_button()}
      disabled={updatesStore.app.status !== 'available'}
      title={m.alerts_app_update_title()}
      description={
        <Show
          when={leavesLegacyApp(configStore.appVersion, updatesStore.app.latestVersion ?? '')}
          fallback={<p>{m.alerts_app_update_description()}</p>}
        >
          <LegacyNotice when />
        </Show>
      }
      onConfirm={() => installAppUpdate()}
    />
  </div>
);

const RefreshAppVersionsButton: Component<{ disabled: boolean }> = (props) => (
  <Tooltip positioning={{ placement: 'bottom' }}>
    <TooltipTrigger
      asChild={(tooltipProps) => (
        <Button
          {...tooltipProps()}
          variant='ghost'
          size='icon'
          class='h-8 w-8 shrink-0'
          disabled={props.disabled}
          onClick={(): void => {
            loadAppReleases().catch(logError);
          }}
        >
          <RefreshIcon class='h-4 w-4' />
        </Button>
      )}
    />
    <TooltipPositioner>
      <TooltipContent>
        <span>{m.app_versions_refresh()}</span>
        <TooltipArrow />
      </TooltipContent>
    </TooltipPositioner>
  </Tooltip>
);

const isReleasesBusy = (): boolean =>
  typeof updatesStore.releases.installingTag === 'string' ||
  updatesStore.releases.status === ReleasesStatus.loading;

const AppVersionPicker: Component = () => {
  const [open, setOpen] = createSignal(false);
  const [selectedTag, setSelectedTag] = createSignal<string>();

  const toggle = (): void => {
    const next = !open();
    setOpen(next);
    if (next && updatesStore.releases.status === ReleasesStatus.idle) {
      loadAppReleases().catch(logError);
    }
  };

  return (
    <div class='flex flex-col gap-3'>
      <div class='flex items-center justify-between gap-2'>
        <Button
          variant='ghost'
          size='sm'
          class='-ml-2 gap-1 self-start px-2'
          aria-expanded={open()}
          onClick={toggle}
        >
          <ExpandMoreIcon
            class={`size-4 transition-transform motion-reduce:transition-none ${open() ? '' : '-rotate-90'}`}
            aria-hidden='true'
          />
          {open() ? m.app_versions_hide() : m.app_versions_show()}
        </Button>
        <Show when={open()}>
          <RefreshAppVersionsButton disabled={isReleasesBusy()} />
        </Show>
      </div>
      <Show when={open()}>
        <p class='text-sm text-muted-foreground'>{m.app_versions_picker_description()}</p>
        <AppVersionList selectedTag={selectedTag()} onSelectTag={setSelectedTag} />
      </Show>
    </div>
  );
};

const AppVersionSection: Component = () => (
  <SettingAnchor id='general.appVersion'>
    <section class='settings-version' aria-label={m.general_settings_app_version_title()}>
      <div class='settings-version-heading'>
        <div class='flex flex-wrap items-center gap-3'>
          <h2>{m.general_settings_app_version_title()}</h2>
          <VersionBadge version={configStore.appVersion} />
        </div>
        <Show when={isUpdaterEnabled}>
          <AppUpdateActions />
        </Show>
      </div>
      <p class='text-sm text-muted-foreground'>{appVersionStatusMessage()}</p>
      <Show when={isUpdaterEnabled && updatesStore.app.status === 'available'}>
        <ReleaseNotes notes={updatesStore.app.releaseNotes} />
      </Show>
      <Show when={isUpdaterEnabled}>
        <AppVersionPicker />
      </Show>
    </section>
  </SettingAnchor>
);

const GeneralSettingsPage: Component = () => (
  <>
    <div class='mb-6 flex flex-col gap-2'>
      <H1>{m.general_settings_page_title()}</H1>
      <P>{m.general_settings_page_description()}</P>
    </div>
    <AppVersionSection />
    <General />
  </>
);

export const Route = createFileRoute('/settings/')({
  component: GeneralSettingsPage,
});
