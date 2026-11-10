import type { JSXElement } from 'solid-js';

import { buttonVariants } from '@manafishrov/ui/button';
import { Link } from '@tanstack/solid-router';
import SettingsIcon from '~icons/material-symbols/settings';

import { isMobile } from '@/lib/platform';
import * as m from '@/paraglide/messages';

import { headerButtonSize } from './buttonSize';

export const SettingsLink = (props: { isMac: boolean }): JSXElement => (
  <Link
    to='/settings'
    class={buttonVariants({ size: headerButtonSize, variant: 'outline', class: 'header-action' })}
    aria-label={m.common_settings()}
    title={`${m.common_settings()} (${props.isMac ? '⌘' : 'Ctrl'}+,)`}
  >
    <SettingsIcon aria-hidden='true' />
    <Show when={isMobile}>
      <span>{m.common_settings()}</span>
    </Show>
  </Link>
);
