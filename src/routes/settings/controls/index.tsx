import { Tabs, TabsContent, TabsList, TabsTrigger } from '@manafishrov/ui/tabs';
import { H1, P } from '@manafishrov/ui/typography';
import { createFileRoute } from '@tanstack/solid-router';
import { For, createSignal, type Component } from 'solid-js';

import { CustomActionsSettings } from '@/features/settings/input/CustomActionsSettings';
import { GamepadSettings } from '@/features/settings/input/gamepadSettings';
import { KeyboardSettings } from '@/features/settings/input/KeyboardSettings';
import { TouchSettings } from '@/features/settings/input/TouchSettings';
import { hasTouchScreen, isMobile } from '@/lib/platform';
import * as m from '@/paraglide/messages';

type ControlsTab = 'touch' | 'gamepad' | 'keyboard';

const TABS: readonly ControlsTab[] = hasTouchScreen
  ? ['touch', 'gamepad', 'keyboard']
  : ['gamepad', 'keyboard'];

const TAB_LABELS: Record<ControlsTab, () => string> = {
  touch: () => m.controls_tab_touch(),
  gamepad: () => m.controls_tab_gamepad(),
  keyboard: () => m.controls_tab_keyboard(),
};

const isTab = (value: string): value is ControlsTab => TABS.some((tab) => tab === value);

/* Opens on the usual input for the device: the sticks on phones and tablets,
   a controller on desktops. Kept for the session, so returning to Controls
   reopens the last tab. */
const [tab, setTab] = createSignal<ControlsTab>(isMobile ? 'touch' : 'gamepad');

const ControlsSettingsPage: Component = () => (
  <>
    <div class='mb-6 flex flex-col gap-2'>
      <H1>{m.controls_page_title()}</H1>
      <P>{m.controls_page_description()}</P>
    </div>
    <Tabs
      value={tab()}
      lazyMount
      unmountOnExit
      onValueChange={(details) => {
        if (isTab(details.value)) {
          setTab(details.value);
        }
      }}
    >
      <TabsList class='self-start'>
        <For each={TABS}>
          {(value) => <TabsTrigger value={value}>{TAB_LABELS[value]()}</TabsTrigger>}
        </For>
      </TabsList>
      <TabsContent value='touch' class='mt-6'>
        <P class='mb-6 text-muted-foreground'>{m.touch_settings_description()}</P>
        <TouchSettings />
      </TabsContent>
      <TabsContent value='gamepad' class='mt-6'>
        <P class='mb-6 text-muted-foreground'>{m.gamepad_page_description()}</P>
        <GamepadSettings />
      </TabsContent>
      <TabsContent value='keyboard' class='mt-6'>
        <P class='mb-6 text-muted-foreground'>
          {isMobile ? `${m.keyboard_hardware_note()} ` : ''}
          {m.keyboard_page_description()}
        </P>
        <KeyboardSettings />
        <CustomActionsSettings kind='keyboard' />
      </TabsContent>
    </Tabs>
  </>
);

export const Route = createFileRoute('/settings/controls/')({
  component: ControlsSettingsPage,
});
