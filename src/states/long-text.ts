import { stretchJson, stretchMessage, transformJsonBody } from '../transform.js';
import type { StateDefinition } from './types.js';
import { dropPageMessages } from './types.js';
import { fulfillRecorded, recordedOrLive } from './http.js';

export const longTextState: StateDefinition = {
  name: 'long-text',
  wait: 'quiet',
  async handleData(route, runtime) {
    const recorded = await recordedOrLive(route, runtime.recording);
    const transformed = transformJsonBody(recorded.body, (value) =>
      stretchJson(value, runtime.visibleText),
    );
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
  async handleEventSource(route) {
    await route.continue();
  },
  handleWebSocket(ws, runtime) {
    dropPageMessages(ws);
    const server = ws.connectToServer();
    server.onMessage((message) => {
      const text = typeof message === 'string' ? message : message.toString('utf8');
      ws.send(stretchMessage(text, runtime.visibleText));
    });
  },
};
