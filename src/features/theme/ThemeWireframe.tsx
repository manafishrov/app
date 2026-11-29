import type { Component, JSX } from 'solid-js';

import type { ThemeColors } from './roles';

type WireframePane = { colors: ThemeColors; clip?: 'left' | 'right' };

const CLIP_PATHS = {
  left: 'polygon(0 0, calc(50% - 1px) 0, calc(50% - 1px) 100%, 0 100%)',
  right: 'polygon(calc(50% + 1px) 0, 100% 0, 100% 100%, calc(50% + 1px) 100%)',
} as const;

/** How strongly a placeholder line shows, as a share of the theme's text colour. */
const STRENGTHS = { heading: 85, label: 70, value: 45, text: 28, faint: 22 } as const;

/** Placeholder text: the theme's own text colour, faint enough to read as a line. */
const line = (colors: ThemeColors, strength: keyof typeof STRENGTHS): string =>
  `color-mix(in srgb, ${colors.foreground} ${STRENGTHS[strength]}%, transparent)`;

const paneStyle = (pane: WireframePane): JSX.CSSProperties => ({
  background: pane.colors.background,
  ...(pane.clip ? { 'clip-path': CLIP_PATHS[pane.clip] } : {}),
});

const TRAFFIC_LIGHTS = ['#ff5f57', '#febc2e', '#28c840'];

const TitleBar: Component<{ colors: ThemeColors }> = (props) => (
  <span
    class='absolute inset-x-0 top-0 flex h-[11%] items-center gap-[2%] border-b px-[3%]'
    style={{ background: props.colors.sidebar, 'border-color': props.colors.border }}
  >
    <For each={TRAFFIC_LIGHTS}>
      {(color) => <span class='aspect-square h-[38%] rounded-full' style={{ background: color }} />}
    </For>
  </span>
);

const NAV_ROWS = ['62%', '48%', '70%', '54%'];

const Sidebar: Component<{ colors: ThemeColors }> = (props) => (
  <span
    class='absolute top-[11%] bottom-0 left-0 flex w-[25%] flex-col gap-[7%] border-r px-[2.5%] pt-[5%]'
    style={{ background: props.colors.sidebar, 'border-color': props.colors.sidebarBorder }}
  >
    <span
      class='flex h-[13%] items-center rounded-[3px] px-[8%]'
      style={{ background: props.colors.sidebarAccent }}
    >
      <span
        class='h-[32%] w-[58%] rounded-full'
        style={{ background: line(props.colors, 'label') }}
      />
    </span>
    <For each={NAV_ROWS}>
      {(width) => (
        <span
          class='ml-[8%] h-[4.5%] rounded-full'
          style={{ width, background: line(props.colors, 'text') }}
        />
      )}
    </For>
  </span>
);

const Card: Component<{ colors: ThemeColors }> = (props) => (
  <span
    class='absolute top-[45%] right-[6%] left-[31%] flex h-[27%] flex-col justify-center gap-[18%] rounded-[4px] border px-[4%] shadow-sm'
    style={{ background: props.colors.card, 'border-color': props.colors.border }}
  >
    <span class='flex items-center justify-between'>
      <span
        class='h-[3px] w-[46%] rounded-full'
        style={{ background: line(props.colors, 'value') }}
      />
      {/* A switch that is on, in the accent. */}
      <span
        class='flex h-[7px] w-[13px] items-center justify-end rounded-full px-px'
        style={{ background: props.colors.primary }}
      >
        <span
          class='size-[5px] rounded-full'
          style={{ background: props.colors.primaryForeground }}
        />
      </span>
    </span>
    <span
      class='h-[3px] w-[62%] rounded-full'
      style={{ background: line(props.colors, 'faint') }}
    />
  </span>
);

const Content: Component<{ colors: ThemeColors }> = (props) => (
  <>
    <span
      class='absolute top-[20%] left-[31%] h-[6%] w-[26%] rounded-full'
      style={{ background: line(props.colors, 'heading') }}
    />
    <span
      class='absolute top-[32%] left-[31%] h-[3.5%] w-[48%] rounded-full'
      style={{ background: line(props.colors, 'text') }}
    />
    <Card colors={props.colors} />
    <span
      class='absolute bottom-[9%] left-[31%] h-[10%] w-[30%] rounded-[3px] border'
      style={{ 'border-color': props.colors.input }}
    />
    <span
      class='absolute right-[6%] bottom-[9%] flex h-[10%] w-[20%] items-center justify-center rounded-[3px]'
      style={{ background: props.colors.primary }}
    >
      <span
        class='h-[26%] w-[52%] rounded-full opacity-80'
        style={{ background: props.colors.primaryForeground }}
      />
    </span>
  </>
);

/**
 * A small drawing of the app window in a theme's colours: title bar, settings
 * list and a page with a card and a primary button. Two panes split it for System.
 */
export const ThemeWireframe: Component<{ panes: WireframePane[] }> = (props) => (
  <span
    aria-hidden='true'
    class='relative block aspect-[16/10] w-full overflow-hidden rounded-lg border border-border shadow-sm'
  >
    <For each={props.panes}>
      {(pane) => (
        <span class='absolute inset-0' style={paneStyle(pane)}>
          <TitleBar colors={pane.colors} />
          <Sidebar colors={pane.colors} />
          <Content colors={pane.colors} />
        </span>
      )}
    </For>
  </span>
);
