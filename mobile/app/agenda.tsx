import {
  Button,
  Card,
  EmptyState,
  FormaText,
  LoadingState,
} from '@forma/ui/native';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { upcoming } from '../../src/booking/alternatives';
import { mondayOf, placeWeek, weekDates } from '../../src/schedule/placement';
import { api, type Availability, type Reservation } from '../src/api';
import { useSession } from '../src/useSession';
import { day, dayjs, time } from '../src/time';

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
  const isProvider = session?.user.role === 'provider';

  const load = useCallback(async () => {
    if (!session) return;
    const r = await api.GET('/reservations');
    setBookings(upcoming(r.data ?? [], new Date()));
    if (session.user.role === 'provider') {
      const w = await api.GET('/availability');
      setWindows(w.data ?? []);
    }
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      if (!session) {
        router.replace('/');
        return;
      }
      load().catch(() => {
        setBookings([]);
        setMessage('The booking service cannot be reached.');
      });
    }, [session, load])
  );

  if (!session || bookings === null)
    return <LoadingState label="Loading your agenda" />;

  const cancel = async (r: Reservation) => {
    const when = `${day(r.startsAt, zone)}, ${time(r.startsAt, zone)}`;
    const { data } = await api
      .POST('/reservations/{reservationId}/cancel', {
        params: { path: { reservationId: r.id } },
      })
      .catch(() => ({ data: undefined }));
    setMessage(data ? `Cancelled ${when}.` : `${when} could not be cancelled.`);
    await load();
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
            await load().catch(() => undefined);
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
                  <Button
                    variant="secondary"
                    size="sm"
                    onPress={() => cancel(r)}
                  >
                    {`Cancel ${time(r.startsAt, zone)}`}
                  </Button>
                </View>
              </Card>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12 },
  booking: { gap: 8 },
});
