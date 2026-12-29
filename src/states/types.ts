import type { BrowserContext, Page, Route, WebSocketRoute } from 'playwright';
import type { Recording } from '../recording.js';
import type { StateName } from '../types.js';

export type StateRuntime = {
  recording: Recording;
  visibleText: string;
  changed: { count: number };
};

export type StateDefinition = {
  name: StateName;
  wait: 'quiet' | 'loading';
  handleData: (route: Route, runtime: StateRuntime) => Promise<void>;
  handleEventSource: (route: Route, runtime: StateRuntime) => Promise<void>;
  handleWebSocket: (ws: WebSocketRoute, runtime: StateRuntime) => void;
  afterLoad?: (page: Page, context: BrowserContext) => Promise<void>;
};

export function dropPageMessages(ws: WebSocketRoute): void {
  ws.onMessage(() => {
    // Never forward messages from the page to the server.
  });
}
