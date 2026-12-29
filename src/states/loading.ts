import type { StateDefinition } from './types.js';
import { dropPageMessages } from './types.js';
import { hangForever } from './http.js';

export const loadingState: StateDefinition = {
  name: 'loading',
  wait: 'loading',
  async handleData(route, runtime) {
    runtime.changed.count += 1;
    await hangForever();
    void route;
  },
  async handleEventSource(route, runtime) {
    runtime.changed.count += 1;
    await hangForever();
    void route;
  },
  handleWebSocket(ws) {
    dropPageMessages(ws);
    const server = ws.connectToServer();
    server.onMessage(() => {
      // Connect, but deliver no messages.
    });
  },
};
