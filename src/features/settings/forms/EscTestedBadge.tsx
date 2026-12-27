import type { Component } from 'solid-js';

import { Badge } from '@manafishrov/ui/badge';

import * as m from '@/paraglide/messages';

const TESTED_CLASS = 'bg-success/10 text-success';
export const CAUTION_CLASS = 'bg-warning/10 text-warning';

export const EscTestedBadge: Component<{ tested: boolean }> = (props) => (
  <Badge class={props.tested ? TESTED_CLASS : CAUTION_CLASS}>
    {props.tested
      ? m.general_rov_settings_esc_firmware_badge_tested()
      : m.general_rov_settings_esc_firmware_badge_untested()}
  </Badge>
);
