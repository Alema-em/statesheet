import { emptyJson, transformJsonBody } from '../transform.js';
import type { StateDefinition } from './types.js';
import { dropPageMessages } from './types.js';
import { fulfillRecorded, hangForever, recordedOrLive } from './http.js';

export const emptyState: StateDefinition = {
  name: 'empty',
  wait: 'quiet',
  async handleData(route, runtime) {
    const recorded = await recordedOrLive(route, runtime.recording);
    const transformed = transformJsonBody(recorded.body, emptyJson);
    if (transformed.changed) runtime.changed.count += 1;
    if (transformed.changed) {
      await fulfillRecorded(route, recorded, {
        body: transformed.body,
        contentType: 'application/json; charset=utf-8',
      });
    } else {
      await fulfillRecorded(route, recorded);
    }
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
