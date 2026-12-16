/**
 * Loads the booking remote (packages/booking-remote) at runtime with the
 * Module Federation runtime, sharing this page's React. The result is the
 * remote, or why the built-in booking is used instead: it did not answer
 * in time, it implements another contract major, or it failed to load.
 */
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import * as ReactDOMClient from 'react-dom/client';
import * as JsxRuntime from 'react/jsx-runtime';
import { createInstance } from '@module-federation/runtime';
import {
  CONTRACT_VERSION,
  incompatibility,
  type BookingRemote,
} from '@reservation/booking-remote/contract';

import { REMOTE_TIMEOUT_MS } from './config';

export { BOOKING_REMOTE_URL, REMOTE_TIMEOUT_MS, SOURCE_KEY } from './config';

export type FallbackReason =
  | 'rolled-back'
  | 'timeout'
  | 'incompatible'
  | 'failed';
export type Outcome =
  | { kind: 'remote'; remote: BookingRemote; ms: number }
  | { kind: 'fallback'; reason: FallbackReason; detail: string; ms: number };

const shared = (version: string, lib: unknown) => ({
  version,
  scope: 'default',
  lib: () => lib,
  shareConfig: { singleton: true, requiredVersion: '^18.2.0' },
});

let instances = 0;

export async function loadBookingRemote(
  url: string,
  timeoutMs = REMOTE_TIMEOUT_MS,
  clock: () => number = () => performance.now()
): Promise<Outcome> {
  const started = clock();
  const ms = () => Math.round(clock() - started);
  // A fresh instance per attempt: a retry or another URL starts clean.
  const federation = createInstance({
    name: `reservation_host_${++instances}`,
    remotes: [
      { name: 'booking', entry: `${url}/remoteEntry.js`, type: 'module' },
    ],
    shared: {
      react: shared(React.version, React),
      'react-dom': shared(ReactDOM.version, ReactDOM),
      'react-dom/client': shared(ReactDOM.version, ReactDOMClient),
      'react/jsx-runtime': shared(React.version, JsxRuntime),
    },
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), timeoutMs);
  });
  try {
    const loaded = await Promise.race([
      federation.loadRemote<{ default?: unknown }>('booking/entry'),
      late,
    ]);
    if (loaded === 'timeout') {
      return {
        kind: 'fallback',
        reason: 'timeout',
        detail: `no answer within ${timeoutMs} ms`,
        ms: ms(),
      };
    }
    const remote = (loaded as { default?: unknown } | null)?.default ?? loaded;
    const why = incompatibility(remote, CONTRACT_VERSION);
    if (why) {
      return {
        kind: 'fallback',
        reason: 'incompatible',
        detail: why,
        ms: ms(),
      };
    }
    return { kind: 'remote', remote: remote as BookingRemote, ms: ms() };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      kind: 'fallback',
      reason: 'failed',
      detail: message.split('\n')[0].slice(0, 200),
      ms: ms(),
    };
  } finally {
    clearTimeout(timer);
  }
}
