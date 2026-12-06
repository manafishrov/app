import type { ComponentProps, JSXElement } from 'solid-js';

import type { SettingId } from './settingsIndex';

type SettingAnchorProps = Omit<ComponentProps<'div'>, 'id'> & {
  /** The entry in `SETTINGS_INDEX` this element renders. */
  id: SettingId;
};

/** Marks where a searchable setting renders, so search can scroll to it, highlight and focus it. */
export const SettingAnchor = (props: SettingAnchorProps): JSXElement => {
  const [local, others] = splitProps(props, ['id']);
  return <div data-setting-id={local.id} {...others} />;
};
