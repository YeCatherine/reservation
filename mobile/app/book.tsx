import {
  Button,
  Card,
  Chip,
  EmptyState,
  FormaText,
  LoadingState,
} from '@forma/ui/native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { suggestAlternatives } from '@reservation/core/booking';
import type { SpanContext } from '@reservation/core/trace';
import { api, type Slot, type User } from '../src/api';
import { bookSlot } from '../src/bookSlot';
import { actionHeaders, startAction } from '../src/tracing';
import { useSession } from '../src/useSession';
import { day, dayjs, time, zoneName } from '../src/time';

const DAYS = 7;
const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  `m-${Date.now()}-${Math.random().toString(36).slice(2)}`;

type Notice =
  | { kind: 'ok'; text: string }
  | { kind: 'error'; text: string; alternatives?: Slot[] };

/**
 * Booking for clients. Deep link: reservation://book?provider=provider1&date=2026-12-18
 * opens that provider and day (the date in the client's zone).
 */
export default function Book() {
  const { session, signOut } = useSession();
  const params = useLocalSearchParams<{ provider?: string; date?: string }>();
  const zone = session?.user.timezone ?? 'UTC';
  const days = useMemo(() => {
    const start = dayjs().tz(zone).startOf('day');
    return Array.from({ length: DAYS }, (_, i) => start.add(i, 'day'));
  }, [zone]);
  const [providers, setProviders] = useState<User[] | null>(null);
  const [providerId, setProviderId] = useState<string | null>(null);
  const [dayIndex, setDayIndex] = useState(0);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotId, setSlotId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  /** Bumped by "Try again" to load the providers again. */
  const [reload, setReload] = useState(0);
  /** One booking attempt: retries reuse its idempotency key and its trace. */
  const attempt = useRef<{
    slotId: string;
    key: string;
    trace?: SpanContext;
  } | null>(null);

  useEffect(() => {
    if (!session) router.replace('/');
  }, [session]);

  // Providers, then the deep link's provider and day if given.
  useEffect(() => {
    if (!session) return;
    api
      .GET('/providers')
      .then(({ data }) => {
        const list = data ?? [];
        setNotice(null);
        setProviders(list);
        const linked = list.find(
          (p) => p.handle === params.provider || p.id === params.provider
        );
        setProviderId(linked?.id ?? list[0]?.id ?? null);
        const linkedDay = days.findIndex(
          (d) => d.format('YYYY-MM-DD') === params.date
        );
        if (linkedDay >= 0) setDayIndex(linkedDay);
      })
      .catch(() => {
        setProviders([]);
        setNotice({
          kind: 'error',
          text: 'The booking service cannot be reached.',
        });
      });
  }, [session, params.provider, params.date, days, reload]);

  const loadSlots = useCallback(
    async (
      from = days[dayIndex],
      to = days[dayIndex].add(1, 'day'),
      headers?: { traceparent: string }
    ) => {
      if (!providerId) return [];
      const { data } = await api.GET('/providers/{providerId}/slots', {
        params: {
          path: { providerId },
          query: { from: from.toISOString(), to: to.toISOString() },
        },
        headers,
      });
      return data ?? [];
    },
    [providerId, days, dayIndex]
  );

  useEffect(() => {
    if (!providerId) return;
    let current = true;
    setSlots(null);
    setSlotId(null);
    loadSlots()
      .then((s) => current && setSlots(s))
      .catch(() => current && setSlots([]));
    return () => {
      current = false;
    };
  }, [providerId, loadSlots]);

  if (!session || providers === null)
    return <LoadingState label="Loading providers" />;
  const selected = slots?.find((s) => s.id === slotId) ?? null;
  const providerName =
    providers.find((p) => p.id === providerId)?.displayName ?? '';

  const book = async () => {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    if (attempt.current?.slotId !== selected.id) {
      attempt.current = { slotId: selected.id, key: newKey() };
    }
    // One trace per booking: its hold, confirm and reloads, and any retry.
    const action = startAction('booking.book', attempt.current.trace);
    attempt.current.trace ??= action.context;
    const headers = actionHeaders(action);
    try {
      const result = await bookSlot(
        api,
        { slotId: selected.id, idempotencyKey: attempt.current.key },
        headers
      );
      action.set('booking.outcome', result.kind);
      if (result.kind === 'unconfirmed') {
        // The attempt and the selection stay, so pressing again confirms it.
        action.fail();
        setNotice({
          kind: 'error',
          text: 'The time is held for you but not booked yet. Try again: retrying will not book twice.',
        });
        return;
      }
      if (result.kind !== 'booked') {
        const fresh = await loadSlots(undefined, undefined, headers);
        setSlots(fresh);
        let alternatives = suggestAlternatives(fresh, selected.startsAt);
        if (alternatives.length === 0) {
          const week = await loadSlots(
            days[dayIndex],
            days[DAYS - 1].add(1, 'day'),
            headers
          );
          alternatives = suggestAlternatives(week, selected.startsAt);
        }
        attempt.current = null;
        setSlotId(null);
        setNotice({
          kind: 'error',
          text:
            result.kind === 'gone'
              ? `${time(selected.startsAt, zone)} is no longer held for you. Choose a time again.`
              : result.status === 409
                ? `${time(selected.startsAt, zone)} was just taken by someone else.`
                : 'That time could not be booked.',
          alternatives,
        });
        return;
      }
      attempt.current = null;
      setSlotId(null);
      setSlots(await loadSlots(undefined, undefined, headers));
      setNotice({
        kind: 'ok',
        text: `Booked ${day(result.reservation.startsAt, zone)}, ${time(result.reservation.startsAt, zone)} with ${providerName}.`,
      });
    } catch (error) {
      action.fail(error);
      setNotice({
        kind: 'error',
        text: 'The booking service cannot be reached. Try again: retrying will not book twice.',
      });
    } finally {
      action.end();
      setBusy(false);
    }
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.page}
    >
      <Stack.Screen
        options={{
          headerRight: () => (
            <Button variant="ghost" size="sm" onPress={() => void signOut()}>
              Sign out
            </Button>
          ),
        }}
      />
      <FormaText>Signed in as {session.user.displayName}</FormaText>
      <Button variant="secondary" onPress={() => router.push('/agenda')}>
        Your bookings
      </Button>
      <Button variant="secondary" onPress={() => router.push('/assistant')}>
        Ask the assistant
      </Button>

      <FormaText variant="heading" accessibilityRole="header">
        Provider
      </FormaText>
      <View
        style={styles.row}
        accessibilityRole="radiogroup"
        accessibilityLabel="Provider"
      >
        {providers.map((p) => (
          <Chip
            key={p.id}
            label={p.displayName}
            selected={p.id === providerId}
            onPress={() => setProviderId(p.id)}
          />
        ))}
      </View>

      <FormaText variant="heading" accessibilityRole="header">
        Select a date
      </FormaText>
      <FormaText variant="caption">Times in {zoneName(zone)}</FormaText>
      <ScrollView
        horizontal
        accessibilityLabel="Dates"
        contentContainerStyle={styles.row}
      >
        {days.map((d, i) => (
          <Chip
            key={d.toISOString()}
            label={d.format('ddd D MMM')}
            selected={i === dayIndex}
            onPress={() => setDayIndex(i)}
          />
        ))}
      </ScrollView>

      <FormaText variant="heading" accessibilityRole="header">
        Select a time
      </FormaText>
      {slots === null ? (
        <LoadingState label="Loading times" />
      ) : slots.length === 0 ? (
        <EmptyState
          title="No times on this day"
          description="Try another date."
          headingLevel={3}
        />
      ) : (
        <View style={styles.wrap} accessibilityLabel="Times">
          {slots.map((s) =>
            s.status === 'free' ? (
              <Chip
                key={s.id}
                label={time(s.startsAt, zone)}
                selected={s.id === slotId}
                onPress={() => setSlotId(s.id)}
              />
            ) : (
              <FormaText key={s.id} variant="caption" style={styles.taken}>
                {`${time(s.startsAt, zone)} ${s.status === 'taken' ? 'taken' : 'past'}`}
              </FormaText>
            )
          )}
        </View>
      )}

      <Button disabled={!selected || busy} loading={busy} onPress={book}>
        {selected
          ? `Confirm booking at ${time(selected.startsAt, zone)}`
          : 'Confirm booking'}
      </Button>

      {notice && (
        <Card>
          <FormaText accessibilityRole="alert" accessibilityLiveRegion="polite">
            {notice.text}
          </FormaText>
          {providers.length === 0 && (
            <Button
              variant="secondary"
              size="sm"
              onPress={() => {
                setProviders(null);
                setReload((n) => n + 1);
              }}
            >
              Try again
            </Button>
          )}
          {notice.kind === 'error' &&
            notice.alternatives &&
            notice.alternatives.length > 0 && (
              <View style={styles.wrap}>
                <FormaText variant="caption">Nearby free times:</FormaText>
                {notice.alternatives.map((a) => (
                  <Chip
                    key={a.id}
                    label={`${day(a.startsAt, zone)}, ${time(a.startsAt, zone)}`}
                    onPress={() => {
                      const index = days.findIndex((d) =>
                        dayjs(a.startsAt).tz(zone).isSame(d, 'day')
                      );
                      setNotice(null);
                      if (index >= 0 && index !== dayIndex) setDayIndex(index);
                      setTimeout(() => setSlotId(a.id), 300);
                    }}
                  />
                ))}
              </View>
            )}
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  taken: { paddingHorizontal: 8, paddingVertical: 12, opacity: 0.8 },
});
