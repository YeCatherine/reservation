import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import {
  api,
  clearSession,
  loadSession,
  saveSession,
  type Session,
} from '../booking/session';
import SignIn from '../booking/SignIn';
import {
  pickOption,
  proposal as pickedProposal,
  tracedTurn,
  type Action,
  type Decision,
  type FreeSlot,
  type Port,
  type Provider,
  type Step,
  type WriteOutcome,
} from '@reservation/core/assistant';
import { tracer } from './tracing';

dayjs.extend(utc);
dayjs.extend(timezone);

type Line = { id: number; from: 'you' | 'assistant'; text: string };

/** The W3C header for a request, when the call belongs to a trace. */
const traceHeaders = (traceparent?: string) =>
  traceparent ? { traceparent } : undefined;

const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  'k-' + Date.now() + '-' + Math.random().toString(36).slice(2);

/**
 * The booking assistant: a conversation that can book, move and cancel the
 * client's visits. It never writes on its own: each change is shown as a
 * proposal with Confirm and Not now, and only Confirm calls the API.
 */
export default function Assistant() {
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const [providers, setProviders] = useState<Provider[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [step, setStep] = useState<Step | null>(null);
  const [busy, setBusy] = useState(false);
  const proposal = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  // The open turn's trace: Confirm and Not now close it.
  const decision = useRef<Decision | null>(null);
  const zone = session?.user.timezone ?? dayjs.tz.guess();

  useEffect(() => {
    if (!session) return;
    api.signIn(session.token);
    void api
      .GET('/providers')
      .then(({ data }) => setProviders((data ?? []) as Provider[]));
  }, [session]);

  // A proposal takes focus so keyboard and screen-reader users meet it first.
  useEffect(() => {
    if (step?.kind === 'confirm') proposal.current?.focus();
  }, [step]);

  const say = (from: Line['from'], text: string) =>
    setLines((all) => [...all, { id: ++seq.current, from, text }]);

  const port: Port = useMemo(
    () => ({
      providers,
      slots: async (providerId, date, traceparent) => {
        const from = dayjs.tz(date, zone);
        const { data } = await api.GET('/providers/{providerId}/slots', {
          params: {
            path: { providerId },
            query: {
              from: from.toISOString(),
              to: from.add(1, 'day').toISOString(),
            },
          },
          headers: traceHeaders(traceparent),
        });
        return (data ?? []) as FreeSlot[];
      },
      bookings: async (traceparent) =>
        ((
          await api.GET('/reservations', {
            headers: traceHeaders(traceparent),
          })
        ).data ?? []) as never,
    }),
    [providers, zone]
  );

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    say('you', text);
    setDraft('');
    setBusy(true);
    try {
      decision.current?.decline();
      const turn = await tracedTurn(
        tracer,
        text,
        { now: new Date(), zone },
        port
      );
      decision.current = turn;
      setStep(turn.step);
      say('assistant', turn.step.text);
    } catch {
      say(
        'assistant',
        'The booking service cannot be reached. Nothing was changed. Try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const pick = (slot: FreeSlot) => {
    if (!step || !('choice' in step)) return;
    const next = pickOption(step, slot, { providers, zone });
    decision.current?.decline();
    decision.current = pickedProposal(tracer, next.action);
    setStep(next);
    say('assistant', next.text);
  };

  /** The write itself; every request carries the write span's traceparent. */
  const write = async (
    action: Action,
    traceparent: string
  ): Promise<WriteOutcome> => {
    const headers = traceHeaders(traceparent);
    if (action.type === 'book') {
      const held = await api.POST('/reservations', {
        body: { slotId: action.slot.id, idempotencyKey: newKey() },
        headers,
      });
      const ok =
        held.data &&
        (held.data.status === 'confirmed' ||
          (
            await api.POST('/reservations/{reservationId}/confirm', {
              params: { path: { reservationId: held.data.id } },
              headers,
            })
          ).data);
      say(
        'assistant',
        ok
          ? 'Done: booked.'
          : 'That time was just taken. Nothing was booked. Ask me for another time.'
      );
      return ok ? 'done' : 'refused';
    }
    if (action.type === 'cancel') {
      const res = await api.POST('/reservations/{reservationId}/cancel', {
        params: { path: { reservationId: action.booking.id } },
        headers,
      });
      say(
        'assistant',
        res.data
          ? 'Done: cancelled.'
          : 'It could not be cancelled (it may have started). Nothing changed.'
      );
      return res.data ? 'done' : 'refused';
    }
    const res = await api.POST('/reservations/{reservationId}/reschedule', {
      params: { path: { reservationId: action.booking.id } },
      body: { slotId: action.slot.id },
      headers,
    });
    say(
      'assistant',
      res.data
        ? 'Done: moved.'
        : 'That time was just taken. Your visit stays where it was.'
    );
    return res.data ? 'done' : 'refused';
  };

  const run = async (action: Action) => {
    setBusy(true);
    try {
      const open = decision.current ?? pickedProposal(tracer, action);
      decision.current = null;
      await open.confirm((traceparent) => write(action, traceparent));
    } catch {
      say(
        'assistant',
        'The booking service cannot be reached. Nothing was changed.'
      );
    } finally {
      setStep(null);
      setBusy(false);
      input.current?.focus();
    }
  };

  if (!session)
    return (
      <SignIn
        title="Sign in to use the assistant"
        accounts={[
          { handle: 'client1', label: 'Client One' },
          { handle: 'client2', label: 'Client Two' },
        ]}
        onSignedIn={(s) => {
          saveSession(s);
          setSession(s);
        }}
      />
    );

  return (
    <Stack spacing={2} sx={{ maxWidth: 720, mx: 'auto' }}>
      <Typography component="h1" variant="h4">
        Booking assistant
      </Typography>
      <Typography variant="body2" color="text.secondary">
        Ask in your own words. I only change a booking after you confirm it.
      </Typography>
      <Paper
        variant="outlined"
        sx={{ p: 2, minHeight: 160 }}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
      >
        {/* The log holds a real list, so each line keeps its list semantics. */}
        <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {lines.map((l) => (
            <Box
              component="li"
              key={l.id}
              sx={{ mb: 1, textAlign: l.from === 'you' ? 'right' : 'left' }}
            >
              <Typography component="span" sx={{ fontWeight: 600 }}>
                {l.from === 'you' ? 'You: ' : 'Assistant: '}
              </Typography>
              <Typography component="span">{l.text}</Typography>
            </Box>
          ))}
        </Box>
      </Paper>
      {step?.kind === 'say' && step.options?.length ? (
        <Stack direction="row" spacing={1} role="group" aria-label="Free times">
          {step.options.map((s) => (
            <Button key={s.id} variant="outlined" onClick={() => pick(s)}>
              {dayjs(s.startsAt).tz(zone).format('HH:mm')}
            </Button>
          ))}
        </Stack>
      ) : null}
      {step?.kind === 'confirm' && (
        <Alert
          severity="info"
          ref={proposal}
          tabIndex={-1}
          role="region"
          aria-label="Proposed change"
          action={
            <Stack direction="row" spacing={1}>
              <Button
                variant="contained"
                disabled={busy}
                onClick={() => void run(step.action)}
              >
                Confirm
              </Button>
              <Button
                disabled={busy}
                sx={{ whiteSpace: 'nowrap' }}
                onClick={() => {
                  decision.current?.decline();
                  decision.current = null;
                  setStep(null);
                  say('assistant', 'OK, nothing changed.');
                  input.current?.focus();
                }}
              >
                Not now
              </Button>
            </Stack>
          }
        >
          {step.text}
        </Alert>
      )}
      <Box
        component="form"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
        sx={{ display: 'flex', gap: 1 }}
      >
        <TextField
          inputRef={input}
          label="Message"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          fullWidth
          autoComplete="off"
        />
        <Button
          type="submit"
          variant="contained"
          disabled={busy || !draft.trim()}
          sx={{
            // As on /book: the theme's gradient stays on when disabled.
            '&.Mui-disabled': {
              background: 'none',
              bgcolor: 'action.disabledBackground',
              color: 'text.secondary',
              boxShadow: 'none',
            },
          }}
        >
          Send
        </Button>
      </Box>
      <Button
        variant="text"
        sx={{ alignSelf: 'flex-start' }}
        onClick={() => {
          // Ends the session on the server too (see BookVisit signOut).
          void api.logout();
          clearSession();
          setSession(null);
        }}
      >
        Sign out
      </Button>
    </Stack>
  );
}
