import type { StateDefinition } from './types.js';
import { dropPageMessages } from './types.js';

const ERROR_BODY = JSON.stringify({ error: 'Internal Server Error' });

export const serverErrorState: StateDefinition = {
  name: 'server-error',
  wait: 'quiet',
  async handleData(route, runtime) {
    runtime.changed.count += 1;
    await route.fulfill({
      status: 500,
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: ERROR_BODY,
    });
  },
  async handleEventSource(route, runtime) {
    runtime.changed.count += 1;
    await route.fulfill({
      status: 500,
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: ERROR_BODY,
    });
  },
  handleWebSocket(ws) {
    dropPageMessages(ws);
    void ws.close({ code: 1011, reason: 'Internal server error' });
  },
};
