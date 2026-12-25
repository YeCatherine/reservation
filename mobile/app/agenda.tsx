import {
  Button,
  Card,
  EmptyState,
  FormaText,
  LoadingState,
} from '@forma/ui/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { upcoming } from '@reservation/core/booking';
import { mondayOf, placeWeek, weekDates } from '@reservation/core/schedule';
import { api, type Availability, type Reservation } from '../src/api';
import { parseSavedAgenda, savedAgendaKey } from '../src/savedAgenda';
import { actionHeaders, startAction } from '../src/tracing';
import { useSession } from '../src/useSession';
import { day, dayjs, time } from '../src/time';
import { APP_VERSION } from '../src/version';

type Row = { key: string; at: number; text: string; reservation?: Reservation };

/**
 * Upcoming visits. Clients can cancel; providers see this week's opening
 * hours and visits by day. Deep link: reservation://agenda
 */
export default function Agenda() {
  const { session, signOut } = useSession();
  const zone = session?.user.timezone ?? 'UTC';
  const [bookings, setBookings] = useState<Reservation[] | null>(null);
  const [windows, setWindows] = useState<Availability[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  /** Set while the service cannot be reached: when the shown agenda was saved, or 'none'. */
  const [offline, setOffline] = useState<string | null>(null);
  const isProvider = session?.user.role === 'provider';

  const load = useCallback(
    async (headers?: { traceparent: string }) => {
      if (!session) return;
      const key = savedAgendaKey(session.user.id);
      try {
        const r = await api.GET('/reservations', { headers });
        const list = upcoming(r.data ?? [], new Date());
        let hours: Availability[] = [];
        if (session.user.role === 'provider') {
          const w = await api.GET('/availability', { headers });
          hours = w.data ?? [];
        }
        setBookings(list);
        setWindows(hours);
        setOffline(null);
        if (r.data) {
          const saved = {
            savedAt: new Date().toISOString(),
            bookings: list,
            windows: hours,
          };
          await AsyncStorage.setItem(key, JSON.stringify(saved)).catch(
            () => undefined
          );
        }
      } catch {
        // No connection: show what this device saved last time, if anything.
        const saved = parseSavedAgenda(
          await AsyncStorage.getItem(key).catch(() => null)
        );
        setBookings(saved ? upcoming(saved.bookings, new Date()) : []);
        setWindows(saved?.windows ?? []);
        setOffline(saved?.savedAt ?? 'none');
      }
    },
    [session]
  );

  useFocusEffect(
    useCallback(() => {
      if (!session) {
        router.replace('/');
        return;
      }
      void load();
    }, [session, load])
  );

  if (!session || bookings === null)
    return <LoadingState label="Loading your agenda" />;

  const cancel = async (r: Reservation) => {
    const when = `${day(r.startsAt, zone)}, ${time(r.startsAt, zone)}`;
    // One trace for the cancel and the reload that shows it.
    const action = startAction('booking.cancel');
    const headers = actionHeaders(action);
    const { data } = await api
      .POST('/reservations/{reservationId}/cancel', {
        params: { path: { reservationId: r.id } },
        headers,
      })
      .catch(() => ({ data: undefined }));
    setMessage(data ? `Cancelled ${when}.` : `${when} could not be cancelled.`);
    await load(headers);
    action.end();
  };

  // Group by local day: the week grid's placement logic, shared with the web.
  const weekStart = mondayOf(new Date(), zone);
  const dates = weekDates(weekStart);
  const days = isProvider
    ? dates
        .map((date, i) => ({
          date,
          rows: [
            ...placeWeek(windows, weekStart, zone)
              .filter((s) => s.day === i)
              .map<Row>((s) => ({
                key: `w-${s.item.id}`,
                at: s.startMin,
                text: `${time(s.item.startsAt, zone)} – ${time(s.item.endsAt, zone)} · Open for booking`,
              })),
            ...placeWeek(bookings, weekStart, zone)
              .filter((s) => s.day === i)
              .map<Row>((s) => ({
                key: `b-${s.item.id}`,
                at: s.startMin + 0.5,
                text: `${time(s.item.startsAt, zone)} – ${time(s.item.endsAt, zone)} · ${s.item.status === 'held' ? 'Held' : 'Booked'}`,
              })),
          ].sort((a, b) => a.at - b.at),
        }))
        .filter((d) => d.rows.length > 0)
    : [];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.page}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
    >
      <Stack.Screen
        options={{
          title: isProvider ? 'This week' : 'Your bookings',
          headerRight: () => (
            <Button variant="ghost" size="sm" onPress={() => void signOut()}>
              Sign out
            </Button>
          ),
        }}
      />
      <FormaText>Signed in as {session.user.displayName}</FormaText>
      {message && <FormaText accessibilityRole="alert">{message}</FormaText>}
      {offline && (
        <Card>
          <FormaText accessibilityRole="alert">
            {offline === 'none'
              ? 'The booking service cannot be reached.'
              : `Offline: showing your bookings saved at ${time(offline, zone)}.`}
          </FormaText>
          <Button variant="secondary" size="sm" onPress={() => void load()}>
            Try again
          </Button>
        </Card>
      )}

      {isProvider ? (
        days.length === 0 ? (
          <EmptyState title="Nothing this week" headingLevel={2} />
        ) : (
          days.map((d) => (
            <Card key={d.date}>
              <FormaText variant="heading" accessibilityRole="header">
                {dayjs.utc(d.date).format('ddd D MMM')}
              </FormaText>
              {d.rows.map((row) => (
                <FormaText key={row.key}>{row.text}</FormaText>
              ))}
            </Card>
          ))
        )
      ) : (
        <>
          <Button variant="secondary" onPress={() => router.push('/book')}>
            Book a visit
          </Button>
          {bookings.length === 0 ? (
            <EmptyState title="No upcoming bookings" headingLevel={2} />
          ) : (
            bookings.map((r) => (
              <Card key={r.id}>
                <View style={styles.booking}>
                  <FormaText>
                    {`${day(r.startsAt, zone)}, ${time(r.startsAt, zone)} – ${time(r.endsAt, zone)}`}
                  </FormaText>
                  <FormaText variant="caption">
                    {r.status === 'held'
                      ? 'Held: confirm on the web'
                      : 'Confirmed'}
                  </FormaText>
                  {!offline && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onPress={() => cancel(r)}
                    >
                      {`Cancel ${time(r.startsAt, zone)}`}
                    </Button>
                  )}
                </View>
              </Card>
            ))
          )}
        </>
      )}
      <FormaText variant="caption">Version {APP_VERSION}</FormaText>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12 },
  booking: { gap: 8 },
});
