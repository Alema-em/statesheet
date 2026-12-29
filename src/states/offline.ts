import type { StateDefinition } from './types.js';
import { dropPageMessages } from './types.js';

export const offlineState: StateDefinition = {
  name: 'offline',
  wait: 'quiet',
  async handleData(route, runtime) {
    runtime.changed.count += 1;
    await route.abort('internetdisconnected');
  },
  async handleEventSource(route, runtime) {
    runtime.changed.count += 1;
    await route.abort('internetdisconnected');
  },
  handleWebSocket(ws) {
    dropPageMessages(ws);
    void ws.close();
  },
  async afterLoad(_page, context) {
    await context.setOffline(true);
  },
};
