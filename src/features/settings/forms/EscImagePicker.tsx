import type { Component } from 'solid-js';

import { createListCollection } from '@manafishrov/ui';
import {
  Combobox,
  ComboboxContent,
  ComboboxControl,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxPositioner,
  ComboboxTrigger,
} from '@manafishrov/ui/combobox';

import type { EscImage } from '@/stores/escScan';

import * as m from '@/paraglide/messages';

import { imageLabel } from './escBoards';
import { EscTestedBadge } from './EscTestedBadge';

const matches = (image: EscImage, query: string): boolean =>
  `${imageLabel(image)} ${image.board}`.toLowerCase().includes(query.trim().toLowerCase());

const ImageOptions: Component<{ images: readonly EscImage[] }> = (props) => (
  <ComboboxPositioner>
    <ComboboxContent>
      <ComboboxList>
        <For each={props.images}>
          {(image) => (
            <ComboboxItem item={image}>
              <span class='flex-1 truncate'>{imageLabel(image)}</span>
              <EscTestedBadge tested={image.tested} />
            </ComboboxItem>
          )}
        </For>
        <ComboboxEmpty>{m.general_rov_settings_esc_firmware_choose_empty()}</ComboboxEmpty>
      </ComboboxList>
    </ComboboxContent>
  </ComboboxPositioner>
);

/** Lets the operator name the board of ESCs that could not. */
export const EscImagePicker: Component<{
  escs: string;
  images: EscImage[];
  value: EscImage | null;
  disabled: boolean;
  onChange: (image: string) => void;
}> = (props) => {
  const [query, setQuery] = createSignal('');
  const collection = createMemo(() =>
    createListCollection({
      items: props.images.filter((image) => matches(image, query())),
      itemToValue: (image) => image.id,
      itemToString: imageLabel,
    }),
  );

  return (
    <Combobox
      collection={collection()}
      value={props.value ? [props.value.id] : []}
      disabled={props.disabled}
      openOnClick
      onInputValueChange={(details) => {
        // Opening the list again shows every image, not only the chosen one.
        setQuery(details.reason === 'input-change' ? details.inputValue : '');
      }}
      onValueChange={(details) => {
        for (const image of details.value) {
          props.onChange(image);
        }
      }}
    >
      <ComboboxLabel class='sr-only'>
        {m.general_rov_settings_esc_firmware_choose_label({ escs: props.escs })}
      </ComboboxLabel>
      <ComboboxControl>
        <ComboboxInput
          class='outline-none!'
          placeholder={m.general_rov_settings_esc_firmware_choose_placeholder()}
          autocomplete='off'
          spellcheck={false}
        />
        <ComboboxTrigger />
      </ComboboxControl>
      <ImageOptions images={collection().items} />
    </Combobox>
  );
};
