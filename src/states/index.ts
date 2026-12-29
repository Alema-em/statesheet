import type { StateName } from '../types.js';
import { emptyState } from './empty.js';
import { loadingState } from './loading.js';
import { longTextState } from './long-text.js';
import { normalState } from './normal.js';
import { offlineState } from './offline.js';
import { serverErrorState } from './server-error.js';
import type { StateDefinition } from './types.js';

export const STATE_DEFINITIONS: Record<StateName, StateDefinition> = {
  normal: normalState,
  loading: loadingState,
  empty: emptyState,
  'server-error': serverErrorState,
  offline: offlineState,
  'long-text': longTextState,
};

export type { StateDefinition, StateRuntime } from './types.js';
