export const STATES = [
  'normal',
  'loading',
  'empty',
  'server-error',
  'offline',
  'long-text',
] as const;

export type StateName = (typeof STATES)[number];

export type RecordedResponse = {
  method: string;
  url: string;
  requestBody: Buffer;
  status: number;
  headers: Record<string, string>;
  body: Buffer;
};

export type BlockedRequest = {
  method: string;
  url: string;
  reason: string;
};

export type CellResult = {
  screen: string;
  url: string;
  state: StateName;
  image: string | null;
  error: string | null;
  pageErrors: string[];
  changedResponses: number;
  pageText: string;
  scrollWidth: number;
  clientWidth: number;
};

export type CaptureReport = {
  screens: { name: string; url: string }[];
  states: StateName[];
  cells: Omit<CellResult, 'pageText' | 'scrollWidth' | 'clientWidth'>[];
  blockedRequests: BlockedRequest[];
  changedResponses: Record<string, number>;
};

export type CaptureOptions = {
  urls: string[];
  outDir: string;
  allowPost: string[];
  allowRemote: boolean;
  onProgress?: (line: string) => void;
};

export type CaptureResult = {
  report: CaptureReport;
  cells: CellResult[];
  blockedRequests: BlockedRequest[];
};
