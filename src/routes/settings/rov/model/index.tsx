import type { Component } from 'solid-js';

import { H1, P } from '@manafishrov/ui/typography';
import { createFileRoute } from '@tanstack/solid-router';

import { ModelAppearanceEditor } from '@/features/settings/model/ModelAppearanceEditor';
import * as m from '@/paraglide/messages';

const ModelRovSettingsPage: Component = () => (
  <>
    <div class='mb-6 flex flex-col gap-2'>
      <H1>{m.settings_rov_model()}</H1>
      <P>{m.model_page_description()}</P>
    </div>
    <ModelAppearanceEditor />
  </>
);

export const Route = createFileRoute('/settings/rov/model/')({
  component: ModelRovSettingsPage,
});
