import type { StateDefinition } from './types.js';
import { dropPageMessages } from './types.js';
import { fulfillRecorded, readLiveResponse } from './http.js';

export const normalState: StateDefinition = {
  name: 'normal',
  wait: 'quiet',
  async handleData(route, runtime) {
    const recorded = await readLiveResponse(route);
    runtime.recording.add(recorded);
    await fulfillRecorded(route, recorded);
  },
  async handleEventSource(route) {
    await route.continue();
  },
  handleWebSocket(ws) {
    dropPageMessages(ws);
    ws.connectToServer();
  },
};
