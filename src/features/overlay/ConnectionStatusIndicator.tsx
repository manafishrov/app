import type { Component } from 'solid-js';

import * as m from '@/paraglide/messages';
import { connectionStatusStore } from '@/stores/connectionStatus';

const ConnectionStatusIndicator: Component = () => (
  <div class='overlay-surface overlay-reading overlay-connection'>
    <span class='flex items-center gap-2'>
      <span
        class='overlay-lamp'
        data-lit=''
        data-tone={connectionStatusStore.isConnected ? 'ok' : 'critical'}
        aria-hidden='true'
      />
      <span class='overlay-value'>
        {connectionStatusStore.isConnected
          ? `${connectionStatusStore.delay ?? '–'} ${m.units_milliseconds()}`
          : m.overlay_connection_offline()}
      </span>
    </span>
  </div>
);

export { ConnectionStatusIndicator };
