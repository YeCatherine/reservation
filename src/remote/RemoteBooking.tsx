/**
 * /book with the booking remote: loads it (loadBooking.ts), mounts it in
 * its own element, and falls back to the built-in booking screen when it
 * does not answer in time, implements another contract, fails to load or
 * fails to render, or when this device was rolled back to the built-in
 * one. The rest of the page (and /schedule) never depends on the remote.
 *
 * With ?inspect (or localStorage reservation.inspector = "on") a module
 * inspector outlines the boundary and shows where the screen came from,
 * with controls to roll back and to try the remote again.
 */
import { useEffect, useRef, useState } from 'react';
import { Box, Button, Stack, Typography, useTheme } from '@mui/material';
import type { BookingHandle } from '@reservation/booking-remote/contract';
import BookVisit from '../booking/BookVisit';
import { RESERVATION_API_URL } from '../booking/session';
import {
  loadBookingRemote,
  REMOTE_TIMEOUT_MS,
  SOURCE_KEY,
  type Outcome,
} from './loadBooking';

export const INSPECTOR_KEY = 'reservation.inspector';

const failureText: Record<string, string> = {
  timeout: 'the booking module did not answer in time',
  incompatible:
    'the booking module is not compatible with this version of the app',
  failed: 'the booking module could not be loaded',
};

function inspectorOn() {
  return (
    new URLSearchParams(window.location.search).has('inspect') ||
    localStorage.getItem(INSPECTOR_KEY) === 'on'
  );
}

export default function RemoteBooking({ url }: { url: string }) {
  const mode = useTheme().palette.mode;
  const [rolledBack, setRolledBack] = useState(
    () => localStorage.getItem(SOURCE_KEY) === 'local'
  );
  const [attempt, setAttempt] = useState(0);
  /** null while loading. */
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [inspect] = useState(inspectorOn);
  const slot = useRef<HTMLDivElement>(null);
  const handle = useRef<BookingHandle | null>(null);

  useEffect(() => {
    if (rolledBack) {
      setOutcome({
        kind: 'fallback',
        reason: 'rolled-back',
        detail: 'rolled back on this device',
        ms: 0,
      });
      return;
    }
    let live = true;
    setOutcome(null);
    loadBookingRemote(url).then((result) => live && setOutcome(result));
    return () => {
      live = false;
    };
  }, [url, rolledBack, attempt]);

  useEffect(() => {
    if (outcome?.kind !== 'remote' || !slot.current) return;
    const loaded = outcome;
    try {
      handle.current = loaded.remote.mount(slot.current, {
        apiUrl: RESERVATION_API_URL,
        colorMode: mode,
        onError: (error) =>
          setOutcome({
            kind: 'fallback',
            reason: 'failed',
            detail: `it stopped while rendering: ${error.message}`,
            ms: loaded.ms,
          }),
      });
    } catch (error) {
      setOutcome({
        kind: 'fallback',
        reason: 'failed',
        detail: `it could not start: ${error instanceof Error ? error.message : error}`,
        ms: loaded.ms,
      });
    }
    return () => {
      const mounted = handle.current;
      handle.current = null;
      // Not during this render: React warns about unmounting a root then.
      setTimeout(() => mounted?.unmount(), 0);
    };
    // mode changes go through update() below, without remounting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcome]);

  useEffect(() => {
    handle.current?.update({ apiUrl: RESERVATION_API_URL, colorMode: mode });
  }, [mode]);

  const rollBack = () => {
    localStorage.setItem(SOURCE_KEY, 'local');
    setRolledBack(true);
  };
  const useRemote = () => {
    localStorage.removeItem(SOURCE_KEY);
    setRolledBack(false);
    setAttempt((n) => n + 1);
  };

  const fromRemote = outcome?.kind === 'remote';
  const failure =
    outcome?.kind === 'fallback' && outcome.reason !== 'rolled-back'
      ? outcome
      : null;

  return (
    <>
      {inspect && (
        <Box
          component="aside"
          aria-label="Module inspector"
          sx={{
            mb: 2,
            p: 2,
            border: 1,
            borderColor: 'divider',
            borderRadius: 2,
            bgcolor: 'background.default',
          }}
        >
          <Typography component="h2" variant="subtitle1">
            Module inspector
          </Typography>
          <Typography id="inspector-source" variant="body2" sx={{ mt: 1 }}>
            {outcome === null
              ? `Loading the booking remote from ${url} (waits ${REMOTE_TIMEOUT_MS} ms)…`
              : fromRemote
                ? `Booking: remote "booking" ${outcome.remote.remoteVersion}, contract ${outcome.remote.contractVersion}, from ${url}, loaded in ${outcome.ms} ms.`
                : `Booking: built-in copy (${outcome.detail}).`}
          </Typography>
          <Stack direction="row" sx={{ mt: 1, flexWrap: 'wrap', gap: 1 }}>
            <Button variant="outlined" onClick={rollBack} disabled={rolledBack}>
              Roll back to built-in booking
            </Button>
            <Button variant="outlined" onClick={useRemote}>
              {rolledBack ? 'Use the remote again' : 'Reload the remote'}
            </Button>
          </Stack>
        </Box>
      )}

      {outcome === null && (
        <Typography role="status" sx={{ py: 2 }}>
          Loading booking…
        </Typography>
      )}
      {failure && (
        <Typography role="status" variant="body2" sx={{ mb: 2 }}>
          Showing the built-in booking: {failureText[failure.reason]}.
        </Typography>
      )}

      <Box
        data-boundary={fromRemote ? 'remote' : 'built-in'}
        sx={
          inspect && outcome
            ? {
                position: 'relative',
                outline: '2px dashed',
                outlineColor: fromRemote ? 'primary.main' : 'text.secondary',
                outlineOffset: 6,
              }
            : undefined
        }
      >
        {inspect && outcome && (
          <Typography
            variant="caption"
            aria-hidden="true"
            sx={{
              position: 'absolute',
              top: -18,
              right: 0,
              px: 0.5,
              bgcolor: 'background.paper',
            }}
          >
            {fromRemote ? 'Remote: booking' : 'Built-in: booking'}
          </Typography>
        )}
        {/* The remote renders into this element with its own React root. */}
        <div ref={slot} hidden={!fromRemote} />
        {outcome?.kind === 'fallback' && <BookVisit />}
      </Box>
    </>
  );
}
