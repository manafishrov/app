import type { Component, JSX } from 'solid-js';

import type { ThemeColors } from './roles';

type WireframePane = { colors: ThemeColors; clip?: 'left' | 'right' };

const CLIP_PATHS = {
  left: 'polygon(0 0, calc(50% - 1px) 0, calc(50% - 1px) 100%, 0 100%)',
  right: 'polygon(calc(50% + 1px) 0, 100% 0, 100% 100%, calc(50% + 1px) 100%)',
} as const;

const paneStyle = (pane: WireframePane): JSX.CSSProperties => ({
  background: pane.colors.background,
  ...(pane.clip ? { 'clip-path': CLIP_PATHS[pane.clip] } : {}),
});

const Sidebar: Component<{ colors: ThemeColors }> = (props) => (
  <span
    class='absolute inset-y-0 left-0 w-[24%] border-r'
    style={{ background: props.colors.sidebar, 'border-color': props.colors.sidebarBorder }}
  >
    <span
      class='absolute top-[14%] left-[12%] h-[9%] w-[76%] rounded-sm'
      style={{ background: props.colors.sidebarAccent }}
    />
    <span
      class='absolute top-[30%] left-[12%] h-[5%] w-[56%] rounded-sm opacity-50'
      style={{ background: props.colors.sidebarForeground }}
    />
    <span
      class='absolute top-[42%] left-[12%] h-[5%] w-[64%] rounded-sm opacity-50'
      style={{ background: props.colors.sidebarForeground }}
    />
  </span>
);

const Content: Component<{ colors: ThemeColors }> = (props) => (
  <>
    <span
      class='absolute top-[14%] left-[31%] h-[7%] w-[30%] rounded-sm'
      style={{ background: props.colors.foreground }}
    />
    <span
      class='absolute top-[28%] left-[31%] h-[4%] w-[52%] rounded-sm opacity-60'
      style={{ background: props.colors.mutedForeground }}
    />
    <span
      class='absolute top-[42%] right-[7%] left-[31%] h-[26%] rounded-sm border'
      style={{ background: props.colors.card, 'border-color': props.colors.border }}
    >
      <span
        class='absolute top-[26%] left-[6%] h-[18%] w-[44%] rounded-sm opacity-60'
        style={{ background: props.colors.mutedForeground }}
      />
      <span
        class='absolute top-[58%] left-[6%] h-[18%] w-[30%] rounded-sm'
        style={{ background: props.colors.secondary }}
      />
    </span>
    <span
      class='absolute right-[7%] bottom-[10%] h-[11%] w-[22%] rounded-sm'
      style={{ background: props.colors.primary }}
    />
    <span
      class='absolute bottom-[10%] left-[31%] h-[11%] w-[32%] rounded-sm border'
      style={{ 'border-color': props.colors.input }}
    />
  </>
);

/** A small drawing of the settings screen in a theme's colours. Two panes split it for System. */
export const ThemeWireframe: Component<{ panes: WireframePane[] }> = (props) => (
  <span
    aria-hidden='true'
    class='relative block h-[8.75rem] w-full overflow-hidden rounded-lg border border-border'
  >
    <For each={props.panes}>
      {(pane) => (
        <span class='absolute inset-0' style={paneStyle(pane)}>
          <Sidebar colors={pane.colors} />
          <Content colors={pane.colors} />
        </span>
      )}
    </For>
  </span>
);
