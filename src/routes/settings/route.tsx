import { cn } from '@manafishrov/ui';
import {
  ScrollArea,
  ScrollAreaCorner,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from '@manafishrov/ui/scroll-area';
import { Outlet, createFileRoute, useLocation, useNavigate } from '@tanstack/solid-router';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { createEffect, createSignal, on, onCleanup, onMount, Show, type Component } from 'solid-js';

import { RecordingButton } from '@/features/header/RecordingButton';
import { SettingsSidebar } from '@/features/settings/SettingsSidebar';
import { isMobile } from '@/lib/platform';
import * as m from '@/paraglide/messages';
import { connectionStatusStore } from '@/stores/connectionStatus';
import { recordingStore } from '@/stores/recording';
import { requestRovConfig, rovConfigRevision } from '@/tauri';

const noop = function noop(): void {
  // Noop
};

const useSettingsLayoutSetup = (setIsFullscreen: (val: boolean) => unknown): void => {
  const location = useLocation();
  const navigate = useNavigate();

  createEffect(() => {
    const path = location().pathname;
    const allowsDrafts =
      path.startsWith('/settings/rov/custom-actions') ||
      path.startsWith('/settings/rov/csv-logging');
    if (!connectionStatusStore.isConnected && path.startsWith('/settings/rov') && !allowsDrafts) {
      navigate({ to: '/settings', replace: true }).catch(noop);
    }
  });

  const updateFullscreenState = (): void => {
    getCurrentWindow().isFullscreen().then(setIsFullscreen).catch(noop);
  };

  let unlistenResize: () => void = noop;

  onMount(() => {
    // Mobile apps are always full screen and have no window to watch.
    if (isMobile) {
      return;
    }
    const win = getCurrentWindow();
    updateFullscreenState();

    win
      .onResized(() => {
        updateFullscreenState();
      })
      .then((cleanup) => {
        unlistenResize = cleanup;
      })
      .catch(noop);
  });

  onCleanup(() => {
    unlistenResize();
  });
};

const useSettingsFocus = (): {
  setViewport: (element: HTMLDivElement) => void;
  setPage: (element: HTMLDivElement) => void;
} => {
  const location = useLocation();
  const [viewport, setViewport] = createSignal<HTMLDivElement>();
  const [page, setPage] = createSignal<HTMLDivElement>();
  createEffect(
    on(
      () => location().pathname,
      () => {
        requestAnimationFrame(() => {
          const currentViewport = viewport();
          if (currentViewport) {
            currentViewport.scrollTo({ top: 0 });
          }
          const currentPage = page();
          const heading = currentPage && currentPage.querySelector('h1');
          if (heading) {
            heading.tabIndex = -1;
            heading.focus({ preventScroll: true });
          }
        });
      },
      { defer: true },
    ),
  );

  return { setViewport, setPage };
};

const SettingsContent: Component = () => {
  const { setViewport, setPage } = useSettingsFocus();
  return (
    <ScrollArea class='relative min-h-0 flex-1'>
      <ScrollAreaViewport
        ref={setViewport}
        tabIndex={-1}
        class='focus-visible:ring-0 focus-visible:outline-none'
      >
        <ScrollAreaContent class='@container'>
          <div ref={setPage} class='settings-page relative mx-auto w-full max-w-4xl'>
            <Show when={rovConfigRevision()} keyed fallback={<Outlet />}>
              {(revision) => (
                <div class='contents' data-rov-config-revision={revision}>
                  <Outlet />
                </div>
              )}
            </Show>
          </div>
        </ScrollAreaContent>
      </ScrollAreaViewport>
      <ScrollAreaScrollbar>
        <ScrollAreaThumb />
      </ScrollAreaScrollbar>
      <ScrollAreaCorner />
    </ScrollArea>
  );
};

const RecordingBanner: Component = () => (
  <Show when={recordingStore.isRecording}>
    <div class='recording-banner' role='status'>
      <span>{m.cockpit_recording_persists()}</span>
      <Show when={isMobile}>
        <RecordingButton />
      </Show>
    </div>
  </Show>
);

const SettingsLayout: Component = () => {
  const [isFullscreen, setIsFullscreen] = createSignal(false);
  useSettingsLayoutSetup(setIsFullscreen);
  return (
    <div
      class={cn(
        'settings-shell',
        isMobile && 'settings-shell--touch',
        !isMobile && !isFullscreen() && 'settings-shell--windowed',
      )}
    >
      <SettingsSidebar />
      <main class='settings-main'>
        <RecordingBanner />
        <SettingsContent />
      </main>
    </div>
  );
};

export const Route = createFileRoute('/settings')({
  component: SettingsLayout,
  loader: requestRovConfig,
});
