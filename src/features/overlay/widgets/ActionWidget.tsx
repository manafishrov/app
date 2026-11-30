import type { Component, JSX } from 'solid-js';

import type { OverlayWidget } from '@/stores/overlayTypes';

import { useIsOverlayPreview } from '@/features/overlay/OverlayPreview';
import { logError } from '@/lib/log';
import { capabilityStore } from '@/stores/capabilities';
import { isActionAvailable } from '@/stores/capabilityAvailability';
import { invokeAction } from '@/tauri/capabilities';

import { actionIcon } from './actionIcons';

const [undef] = [] as undefined[];

type Activation = { press: () => void; release: () => void; held: () => boolean };

const useActivation = (id: () => string, preview: () => boolean): Activation => {
  let activeId: string | null = null;
  // Drives the pressed look for keyboard and gamepad presses too, which have no `:active`.
  const [held, setHeld] = createSignal(false);
  const press = (): void => {
    if (activeId === null && !preview() && isActionAvailable(id())) {
      activeId = id();
      setHeld(true);
      invokeAction(activeId, 'press').catch(logError);
    }
  };
  const release = (): void => {
    if (activeId !== null) {
      if (capabilityStore.connected) {
        invokeAction(activeId, 'release').catch(logError);
      }
      activeId = null;
      setHeld(false);
    }
  };
  createEffect(() => {
    if (!isActionAvailable(id())) {
      release();
    }
  });
  onMount(() => {
    window.addEventListener('blur', release);
  });
  onCleanup(() => {
    window.removeEventListener('blur', release);
    release();
  });
  return { press, release, held };
};

type KeyboardHandlers = Pick<
  JSX.ButtonHTMLAttributes<HTMLButtonElement>,
  'onKeyDown' | 'onKeyUp' | 'onClick'
>;
const keyboardHandlers = (activation: Activation): KeyboardHandlers => ({
  onKeyDown: (event): void => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      activation.press();
    }
  },
  onKeyUp: (event): void => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      activation.release();
    }
  },
  onClick: (event): void => {
    // Assistive technologies can activate a button without a pointer or key event.
    if (event.detail === 0) {
      activation.press();
      activation.release();
    }
  },
});

type ActionFace = { iconName: () => string | undefined; label: () => string; name: () => string };

/** What a button shows: its icon, its visible label and the name read out for it. */
const actionFace = (props: { widget: OverlayWidget }, id: () => string): ActionFace => {
  /** The operator's choice for this button, otherwise the icon the script declares. */
  const iconName = (): string | undefined => {
    const declared = capabilityStore.catalog.actions.find((action) => action.id === id());
    return props.widget.options.icon ?? (declared ? (declared.icon ?? undef) : undef);
  };
  /** Without an icon a button always shows a name, falling back to the action's id. */
  const label = (): string => {
    const custom = props.widget.options.label;
    return custom === undef || (custom === '' && actionIcon(iconName()) === undef) ? id() : custom;
  };
  return { iconName, label, name: () => (label() === '' ? id() : label()) };
};

export const ActionWidget: Component<{ widget: OverlayWidget }> = (props) => {
  const preview = useIsOverlayPreview();
  const id = (): string => props.widget.options.sourceId ?? '';
  const activation = useActivation(id, preview);
  const { iconName, label, name } = actionFace(props, id);
  const running = (): boolean => {
    const sample = capabilityStore.samples[`${id()}.running`];
    return Boolean(sample && sample.value === true);
  };
  return (
    <button
      type='button'
      class='overlay-surface overlay-action-widget pointer-events-auto'
      data-running={running()}
      data-held={activation.held()}
      aria-pressed={running()}
      title={name()}
      aria-label={name()}
      disabled={!preview() && !isActionAvailable(id())}
      onPointerDown={(event) => {
        if (event.button === 0) {
          event.currentTarget.setPointerCapture(event.pointerId);
          activation.press();
        }
      }}
      onPointerUp={activation.release}
      onPointerCancel={activation.release}
      onLostPointerCapture={activation.release}
      onBlur={activation.release}
      {...keyboardHandlers(activation)}
    >
      <Show when={actionIcon(iconName())}>
        {(icon) => {
          const { Icon } = icon();
          return <Icon class='overlay-action-icon' />;
        }}
      </Show>
      {/* An icon can stand alone: clearing the label leaves only the icon. */}
      <Show when={label() !== ''}>
        <span class='overlay-action-label'>{label()}</span>
      </Show>
    </button>
  );
};
