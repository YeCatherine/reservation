import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { afterClaim } from './claimOutcome';
import {
  Alert,
  Box,
  Button,
  List,
  ListItem,
  ListItemText,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import type { Reservation, Slot, User } from '@reservation/api/client';
import {
  api,
  clearSession,
  loadSession,
  saveSession,
  type Session,
} from './session';
import { suggestAlternatives, upcoming } from '@reservation/core/booking';
import SignIn from './SignIn';
import { clearPrivateData, recall, remember } from './offline';

dayjs.extend(utc);
dayjs.extend(timezone);

const DAYS = 7;
const time = (iso: string, zone: string) =>
  dayjs(iso).tz(zone).format('h:mm A');
const day = (iso: string, zone: string) =>
  dayjs(iso).tz(zone).format('ddd D MMM');

/** "Pacific time" style label for the zone the times are shown in. */
function zoneName(zone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    timeZoneName: 'long',
  }).formatToParts(new Date());
  return (
    parts
      .find((p) => p.type === 'timeZoneName')
      ?.value.replace(/ (Standard|Daylight) Time$/, ' time') ?? zone
  );
}

type Notice =
  | { kind: 'ok'; text: string }
  | { kind: 'error'; text: string; alternatives?: Slot[] };

/** A new key for each booking attempt; retries of one attempt reuse it. */
const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** Whether the browser says it is online; follows the online/offline events. */
function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/**
 * Client booking against the Reservation API: pick a provider, a day and
 * a free time, then confirm. The database settles races; a time someone
 * else just took comes back as "taken" with the nearest free times.
 */
export default function BookVisit() {
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const [providers, setProviders] = useState<User[]>([]);
  const [providerId, setProviderId] = useState<string | null>(null);
  const [dayIndex, setDayIndex] = useState(0);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotId, setSlotId] = useState<string | null>(null);
  const [bookings, setBookings] = useState<Reservation[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const attempt = useRef<{ slotId: string; key: string } | null>(null);
  // A suggested time on another day: selected once that day's times load.
  const pending = useRef<string | null>(null);
  const online = useOnline();
  // When the schedule on screen is the copy saved on this device.
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  // A confirmed booking being moved to another time (same provider).
  const [moving, setMoving] = useState<Reservation | null>(null);
  const movingBanner = useRef<HTMLDivElement>(null);
  const wasOnline = useRef(online);
  const userId = session?.user.id;

  const zone = session?.user.timezone ?? dayjs.tz.guess();
  const days = useMemo(() => {
    const start = dayjs().tz(zone).startOf('day');
    return Array.from({ length: DAYS }, (_, i) => start.add(i, 'day'));
  }, [zone]);

  useEffect(() => {
    if (session) api.signIn(session.token);
    else api.signOut();
  }, [session]);

  /**
   * 'session' (the button): ends this session on the server too, so a copy
   * of the token stops working. 'everywhere': every session of this user.
   * 'local': the server already refused the token (401); only forget it.
   */
  const signOut = (end: 'session' | 'everywhere' | 'local' = 'session') => {
    if (end === 'local') api.signOut();
    else void api.logout({ everywhere: end === 'everywhere' });
    clearSession();
    void clearPrivateData();
    setSession(null);
    setBookings([]);
    setNotice(null);
    setSavedAt(null);
  };

  // Back online: drop the saved copy from view and load fresh data.
  useEffect(() => {
    if (online && !wasOnline.current) {
      setSavedAt(null);
      setRefresh((n) => n + 1);
    }
    wasOnline.current = online;
  }, [online]);

  /** Online: load and keep a copy on this device. Offline: that copy. */
  const withCopy = useCallback(
    async <T,>(key: string, load: () => Promise<T | undefined>) => {
      try {
        const value = await load();
        if (value !== undefined && userId) {
          remember(localStorage, userId, key, value);
        }
        return value;
      } catch (error) {
        const saved = userId ? recall<T>(localStorage, userId, key) : null;
        if (!saved) throw error;
        setSavedAt(saved.savedAt);
        return saved.value;
      }
    },
    [userId]
  );

  const loadBookings = useCallback(async () => {
    const data = await withCopy('bookings', async () => {
      const { data: list, response } = await api.GET('/reservations');
      if (response.status === 401) {
        signOut('local');
        return undefined;
      }
      return list;
    });
    if (data) setBookings(upcoming(data, new Date()));
  }, [withCopy]);

  const loadSlots = useCallback(
    async (from = days[dayIndex], to = days[dayIndex].add(1, 'day')) => {
      if (!providerId) return [];
      const range = `${from.toISOString()}.${to.toISOString()}`;
      const data = await withCopy(`slots.${providerId}.${range}`, async () => {
        const { data: list } = await api.GET('/providers/{providerId}/slots', {
          params: {
            path: { providerId },
            query: { from: from.toISOString(), to: to.toISOString() },
          },
        });
        return list;
      });
      return data ?? [];
    },
    [providerId, days, dayIndex, withCopy]
  );

  useEffect(() => {
    if (!session) return;
    api.signIn(session.token);
    withCopy('providers', async () => (await api.GET('/providers')).data)
      .then((data) => {
        if (!data) return;
        setProviders(data);
        setProviderId((current) => current ?? data[0]?.id ?? null);
      })
      .catch(() =>
        setNotice({
          kind: 'error',
          text: 'The booking service cannot be reached. Check your connection.',
        })
      );
    void loadBookings().catch(() => undefined);
  }, [session, loadBookings, withCopy, refresh]);

  useEffect(() => {
    if (!session || !providerId) return;
    // A slower answer for a day or provider no longer shown is dropped.
    let current = true;
    setSlots(null);
    setSlotId(null);
    loadSlots()
      .then((loaded) => {
        if (!current) return;
        setSlots(loaded);
        if (pending.current && loaded.some((s) => s.id === pending.current)) {
          setSlotId(pending.current);
        }
        pending.current = null;
      })
      .catch(() => current && setSlots([]));
    return () => {
      current = false;
    };
  }, [session, providerId, dayIndex, loadSlots, refresh]);

  if (!session) {
    return (
      <>
        <Typography component="h1" variant="h4">
          Book a visit
        </Typography>
        <SignIn
          title="Sign in to book"
          accounts={[
            { handle: 'client1', label: 'Client One' },
            { handle: 'client2', label: 'Client Two' },
          ]}
          onSignedIn={(s) => {
            saveSession(s);
            api.signIn(s.token);
            setSession(s);
          }}
        />
      </>
    );
  }

  const providerName = (id: string) =>
    providers.find((p) => p.id === id)?.displayName ?? 'Provider';
  const selected = slots?.find((s) => s.id === slotId) ?? null;

  /** After a refusal: the nearest free times that day, else this week. */
  const alternativesFor = async (wanted: Slot) => {
    const today = await loadSlots();
    setSlots(today);
    let found = suggestAlternatives(today, wanted.startsAt);
    if (found.length === 0) {
      const week = await loadSlots(
        days[dayIndex],
        days[DAYS - 1].add(1, 'day')
      );
      found = suggestAlternatives(week, wanted.startsAt);
    }
    return found;
  };

  /** Moves the booking being moved to the selected time. */
  const moveBooking = async (from: Reservation, to: Slot) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.POST('/reservations/{reservationId}/reschedule', {
        params: { path: { reservationId: from.id } },
        body: { slotId: to.id },
      });
      if (!res.data) {
        const status = res.response.status;
        const alternatives =
          status === 409 ? await alternativesFor(to) : undefined;
        setSlotId(null);
        setNotice({
          kind: 'error',
          text:
            status === 409
              ? `${time(to.startsAt, zone)} was just taken by someone else. Your booking was not moved.`
              : status === 422
                ? `${time(to.startsAt, zone)} can no longer be booked. Your booking was not moved.`
                : 'Your booking could not be moved.',
          alternatives,
        });
        return;
      }
      setMoving(null);
      setSlotId(null);
      setSlots(await loadSlots());
      await loadBookings();
      setNotice({
        kind: 'ok',
        text: `Moved to ${day(res.data.startsAt, zone)}, ${time(res.data.startsAt, zone)} with ${providerName(res.data.providerId)}.`,
      });
    } catch {
      setNotice({
        kind: 'error',
        text: 'The booking service cannot be reached. Your booking was not moved.',
      });
    } finally {
      setBusy(false);
    }
  };

  const startMoving = (r: Reservation) => {
    setNotice(null);
    setMoving(r);
    setProviderId(r.providerId);
    const index = days.findIndex((d) =>
      dayjs(r.startsAt).tz(zone).isSame(d, 'day')
    );
    if (index >= 0) setDayIndex(index);
    // Keyboard and screen-reader users land on the instructions.
    setTimeout(() => movingBanner.current?.focus(), 0);
  };

  const confirmBooking = async () => {
    if (!selected) return;
    if (moving) {
      await moveBooking(moving, selected);
      return;
    }
    if (!navigator.onLine) {
      setNotice({
        kind: 'error',
        text: 'You are offline: nothing was booked.',
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    if (attempt.current?.slotId !== selected.id) {
      attempt.current = { slotId: selected.id, key: newKey() };
    }
    try {
      const held = await api.POST('/reservations', {
        body: { slotId: selected.id, idempotencyKey: attempt.current.key },
      });
      if (!held.data) {
        const status = held.response.status;
        const alternatives = await alternativesFor(selected);
        setSlotId(null);
        attempt.current = null;
        setNotice({
          kind: 'error',
          text:
            status === 409
              ? `${time(selected.startsAt, zone)} was just taken by someone else.`
              : status === 422
                ? `${time(selected.startsAt, zone)} can no longer be booked.`
                : 'That time could not be booked.',
          alternatives,
        });
        return;
      }
      // A retry returns the original reservation, which may be booked or gone.
      const next = afterClaim(held.data.status);
      if (next === 'gone') {
        attempt.current = null;
        setSlotId(null);
        setSlots(await loadSlots());
        setNotice({
          kind: 'error',
          text: `${time(selected.startsAt, zone)} is no longer held for you. Choose a time again.`,
          alternatives: await alternativesFor(selected),
        });
        return;
      }
      const confirmed =
        next === 'already-booked'
          ? held
          : await api.POST('/reservations/{reservationId}/confirm', {
              params: { path: { reservationId: held.data.id } },
            });
      attempt.current = null;
      setSlotId(null);
      setSlots(await loadSlots());
      await loadBookings();
      setNotice(
        confirmed.data
          ? {
              kind: 'ok',
              text: `Booked ${day(held.data.startsAt, zone)}, ${time(held.data.startsAt, zone)} with ${providerName(held.data.providerId)}.`,
            }
          : confirmed.response.status === 409
            ? {
                kind: 'error',
                text: 'The hold ran out before it could be confirmed. Choose a time again.',
              }
            : {
                kind: 'error',
                text: 'The time is held for you but not confirmed yet: confirm it below before the hold runs out.',
              }
      );
    } catch {
      // Network failure: the same key makes a retry safe.
      setNotice({
        kind: 'error',
        text: 'The booking service cannot be reached. Try again: retrying will not book twice.',
      });
    } finally {
      setBusy(false);
    }
  };

  const act = async (r: Reservation, action: 'confirm' | 'cancel') => {
    setNotice(null);
    const path =
      action === 'confirm'
        ? '/reservations/{reservationId}/confirm'
        : '/reservations/{reservationId}/cancel';
    const { data } = await api
      .POST(path, { params: { path: { reservationId: r.id } } })
      .catch(() => ({ data: undefined }));
    await loadBookings().catch(() => undefined);
    if (providerId === r.providerId)
      setSlots(await loadSlots().catch(() => []));
    const when = `${day(r.startsAt, zone)}, ${time(r.startsAt, zone)}`;
    setNotice(
      data
        ? {
            kind: 'ok',
            text:
              action === 'confirm'
                ? `Confirmed ${when}.`
                : `Cancelled ${when}.`,
          }
        : {
            kind: 'error',
            text:
              action === 'confirm'
                ? `${when} could not be confirmed: the hold may have run out.`
                : `${when} could not be cancelled.`,
          }
    );
  };

  return (
    <>
      <Typography component="h1" variant="h4">
        Book a visit
      </Typography>
      <Stack
        direction="row"
        spacing={2}
        alignItems="center"
        sx={{ mt: 1, flexWrap: 'wrap' }}
      >
        <Typography>Signed in as {session.user.displayName}</Typography>
        <Button variant="text" onClick={() => signOut()}>
          Sign out
        </Button>
        <Button
          variant="text"
          disabled={!online}
          onClick={() => signOut('everywhere')}
        >
          Sign out everywhere
        </Button>
      </Stack>
      {!online && (
        <Alert severity="info" role="status" sx={{ mt: 2 }}>
          You are offline.{' '}
          {savedAt
            ? `Showing your schedule as saved on ${day(savedAt, zone)} at ${time(savedAt, zone)}.`
            : 'Nothing is saved on this device yet.'}{' '}
          Booking, confirming and cancelling need a connection.
        </Alert>
      )}

      <Typography
        component="h2"
        variant="h6"
        sx={{ mt: 3 }}
        id="provider-label"
      >
        Provider
      </Typography>
      <ToggleButtonGroup
        exclusive
        aria-labelledby="provider-label"
        value={providerId}
        disabled={moving !== null}
        onChange={(_, v) => v && setProviderId(v)}
        sx={{ mt: 1, flexWrap: 'wrap' }}
      >
        {providers.map((p) => (
          <ToggleButton key={p.id} value={p.id}>
            {p.displayName}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="baseline"
        sx={{ mt: 3, flexWrap: 'wrap' }}
      >
        <Typography component="h2" variant="h6" id="date-label">
          Select a date
        </Typography>
        <Typography variant="body2">Times in {zoneName(zone)}</Typography>
      </Stack>
      <ToggleButtonGroup
        exclusive
        aria-labelledby="date-label"
        value={dayIndex}
        onChange={(_, v) => v !== null && setDayIndex(v)}
        sx={{
          mt: 1,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))',
          gap: 1,
        }}
      >
        {days.map((d, i) => (
          <ToggleButton
            key={d.toISOString()}
            value={i}
            sx={{ flexDirection: 'column', border: 1 }}
          >
            <span>{d.format('ddd')}</span>
            <strong>{d.format('D')}</strong>
            <span className="visually-hidden"> {d.format('MMMM')}</span>
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      <Typography component="h2" variant="h6" sx={{ mt: 3 }} id="time-label">
        Select a time
      </Typography>
      {slots === null ? (
        <Typography sx={{ mt: 1 }}>Loading times…</Typography>
      ) : slots.length === 0 ? (
        <Typography sx={{ mt: 1 }}>
          {online
            ? 'No times on this day. Try another date.'
            : 'Times for this day are not saved on this device.'}
        </Typography>
      ) : (
        <ToggleButtonGroup
          exclusive
          aria-labelledby="time-label"
          value={slotId}
          onChange={(_, v) => setSlotId(v)}
          sx={{
            mt: 1,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))',
            gap: 1,
          }}
        >
          {slots.map((s) => (
            <ToggleButton
              key={s.id}
              value={s.id}
              disabled={s.status !== 'free'}
              aria-label={
                s.status === 'free'
                  ? time(s.startsAt, zone)
                  : `${time(s.startsAt, zone)}, ${s.status === 'taken' ? 'taken' : 'past'}`
              }
              sx={{ border: 1 }}
            >
              {time(s.startsAt, zone)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      )}

      {moving && (
        <Alert
          ref={movingBanner}
          tabIndex={-1}
          severity="info"
          role="status"
          sx={{ mt: 3 }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => setMoving(null)}
            >
              Keep {time(moving.startsAt, zone)}
            </Button>
          }
        >
          Moving your booking of {day(moving.startsAt, zone)},{' '}
          {time(moving.startsAt, zone)}: choose a new time with{' '}
          {providerName(moving.providerId)}, then move it.
        </Alert>
      )}
      <Button
        variant="contained"
        size="large"
        fullWidth
        disabled={!selected || busy || !online}
        onClick={confirmBooking}
        sx={{
          mt: 3,
          // The theme's gradient stays on when disabled; make it read as off.
          '&.Mui-disabled': {
            background: 'none',
            bgcolor: 'action.disabledBackground',
            color: 'text.secondary',
            boxShadow: 'none',
          },
        }}
      >
        {moving
          ? selected
            ? `Move booking to ${time(selected.startsAt, zone)}`
            : 'Move booking'
          : selected
            ? `Confirm booking at ${time(selected.startsAt, zone)}`
            : 'Confirm booking'}
      </Button>

      <Box id="booking-notice" aria-live="polite" sx={{ mt: 2 }}>
        {notice?.kind === 'ok' && (
          <Alert severity="success">{notice.text}</Alert>
        )}
        {notice?.kind === 'error' && (
          <Alert severity="warning">
            {notice.text}
            {notice.alternatives && notice.alternatives.length > 0 && (
              <>
                {' '}
                Nearby free times:
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ mt: 1, flexWrap: 'wrap' }}
                >
                  {notice.alternatives.map((a) => (
                    <Button
                      key={a.id}
                      variant="outlined"
                      size="small"
                      onClick={() => {
                        const index = days.findIndex((d) =>
                          dayjs(a.startsAt).tz(zone).isSame(d, 'day')
                        );
                        if (index >= 0 && index !== dayIndex) {
                          // Selected once that day's times have loaded.
                          pending.current = a.id;
                          setDayIndex(index);
                        } else {
                          setSlotId(a.id);
                        }
                        setNotice(null);
                      }}
                    >
                      {day(a.startsAt, zone)}, {time(a.startsAt, zone)}
                    </Button>
                  ))}
                </Stack>
              </>
            )}
            {notice.alternatives &&
              notice.alternatives.length === 0 &&
              ' No other free times this week.'}
          </Alert>
        )}
      </Box>

      <Typography component="h2" variant="h6" sx={{ mt: 4 }}>
        Your bookings
      </Typography>
      {bookings.length === 0 ? (
        <Typography sx={{ mt: 1 }}>No upcoming bookings.</Typography>
      ) : (
        <List aria-label="Your bookings">
          {bookings.map((r) => (
            <ListItem key={r.id} divider sx={{ flexWrap: 'wrap', gap: 1 }}>
              <ListItemText
                primary={`${day(r.startsAt, zone)}, ${time(r.startsAt, zone)} – ${time(r.endsAt, zone)} · ${providerName(r.providerId)}`}
                secondary={
                  r.status === 'held' && r.holdExpiresAt
                    ? `Held until ${time(r.holdExpiresAt, zone)}: confirm to keep it`
                    : 'Confirmed'
                }
              />
              {r.status === 'held' && (
                <Button
                  variant="contained"
                  size="small"
                  disabled={!online}
                  onClick={() => act(r, 'confirm')}
                >
                  Confirm
                  <span className="visually-hidden">
                    {' '}
                    {time(r.startsAt, zone)}
                  </span>
                </Button>
              )}
              {r.status === 'confirmed' && (
                <Button
                  variant="outlined"
                  size="small"
                  disabled={!online || moving?.id === r.id}
                  onClick={() => startMoving(r)}
                >
                  Move
                  <span className="visually-hidden">
                    {' '}
                    {day(r.startsAt, zone)}, {time(r.startsAt, zone)}
                  </span>
                </Button>
              )}
              <Button
                variant="outlined"
                color="secondary"
                size="small"
                disabled={!online}
                onClick={() => act(r, 'cancel')}
              >
                Cancel
                <span className="visually-hidden">
                  {' '}
                  {day(r.startsAt, zone)}, {time(r.startsAt, zone)}
                </span>
              </Button>
            </ListItem>
          ))}
        </List>
      )}
    </>
  );
}
