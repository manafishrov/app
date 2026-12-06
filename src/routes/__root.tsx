import type { Component } from 'solid-js';

import { LocaleProvider, Theme, ThemeProvider } from '@manafishrov/ui';
import { Toaster } from '@manafishrov/ui/toaster';
import { HeadContent, Outlet, createRootRoute } from '@tanstack/solid-router';

import { CompatibilityWarningAlertDialog } from '@/features/compatibility/CompatibilityWarningAlertDialog';
import { createDetectionController } from '@/features/detection/controller';
import { FeedbackToaster } from '@/features/feedback/FeedbackToaster';
import { Header } from '@/features/header';
import { ThemeRuntime } from '@/features/theme/ThemeRuntime';
import { VideoSessionProvider } from '@/features/videoStream/Session';
import { loadCompatibility } from '@/lib/compatibility';
import { disableContextMenu } from '@/lib/contextMenu';
import { trackCutoutSide } from '@/lib/cutoutSide';
import { logError } from '@/lib/log';
import { trackNativeInsets } from '@/lib/mobileInsets';
import { disablePageZoom } from '@/lib/pageZoom';
import { isAndroid, isIOS, isMobile } from '@/lib/platform';
import { trackVisualViewport } from '@/lib/visualViewport';
import * as m from '@/paraglide/messages';
import { getLocale } from '@/paraglide/runtime';
import { configStore } from '@/stores/config';
import {
  checkForAppUpdates,
  closeSplashscreen,
  getConfig,
  initializeVideoDirectory,
  isUpdaterEnabled,
  recoverTempRecordings,
  setupAllListeners,
} from '@/tauri';

const setupAppListeners = (cleanupFns: (() => void)[]): void => {
  setupAllListeners()
    .then((tauriCleanup) => {
      cleanupFns.push(tauriCleanup);

      const contextMenuCleanup = disableContextMenu();
      if (contextMenuCleanup) {
        cleanupFns.push(contextMenuCleanup);
      }

      if (isUpdaterEnabled && configStore.checkForAppUpdatesOnStartup) {
        checkForAppUpdates(true).catch(logError);
      }
      return initializeVideoDirectory().then(() => recoverTempRecordings());
    })
    .catch(() => {
      const contextMenuCleanup = disableContextMenu();
      if (contextMenuCleanup) {
        cleanupFns.push(contextMenuCleanup);
      }
    });
};

const RootLayout: Component = () => {
  const cleanupFns: (() => void)[] = [];
  createDetectionController();

  onMount(() => {
    cleanupFns.push(disablePageZoom());
    if (isMobile) {
      cleanupFns.push(trackVisualViewport());
    }
    if (isAndroid) {
      cleanupFns.push(trackNativeInsets());
    }
    if (isIOS) {
      cleanupFns.push(trackCutoutSide());
    }
    setTimeout(closeSplashscreen, 0);
    loadCompatibility().catch(logError);
    setupAppListeners(cleanupFns);
  });

  onCleanup(() => {
    for (const fn of cleanupFns) {
      fn();
    }
  });

  return (
    <>
      <HeadContent />
      {/* Keep the default in step with the pre-paint scripts in index.html and splashscreen.html. */}
      <ThemeProvider defaultTheme={Theme.dark}>
        <LocaleProvider locale={getLocale()}>
          <VideoSessionProvider>
            <Show when={!isMobile}>
              <Header />
            </Show>
            <Outlet />
          </VideoSessionProvider>
          {/* Mobile feedback stays inside the camera scene; desktop keeps the library toast. */}
          <Show when={isMobile} fallback={<Toaster />}>
            <FeedbackToaster />
          </Show>
          <CompatibilityWarningAlertDialog />
          <ThemeRuntime />
        </LocaleProvider>
      </ThemeProvider>
    </>
  );
};

const handleBeforeLoad = (): void => {
  document.documentElement.setAttribute('lang', getLocale());
};

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        title: m.app_title(),
      },
      {
        name: 'description',
        content: m.app_description(),
      },
    ],
  }),
  component: RootLayout,
  beforeLoad: handleBeforeLoad,
  loader: getConfig,
});
