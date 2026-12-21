import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import {
  Alert,
  Box,
  Button,
  List,
  ListItem,
  ListItemText,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import type {
  Availability,
  Reservation,
  SharedCalendar,
  TeamMember,
} from '@reservation/api/client';
import {
  api,
  clearSession,
  loadSession,
  saveSession,
  type Session,
} from '../booking/session';
import { clearPrivateData } from '../booking/offline';
import SignIn from '../booking/SignIn';
import {
  hourRange,
  mondayOf,
  placeWeek,
  weekDates,
  type Segment,
} from '@reservation/core/schedule';
import { brand } from '../components/ui/components/getLPTheme';

dayjs.extend(utc);
dayjs.extend(timezone);

/** Height of one hour in the week grid (15 minutes = 16 px). */
export const HOUR_PX = 64;

const clock = (iso: string, zone: string) =>
  dayjs(iso).tz(zone).format('h:mm A');
const span = (a: string, b: string, zone: string) =>
  `${clock(a, zone)} – ${clock(b, zone)}`;
const dayLabel = (date: string) => dayjs.utc(date).format('ddd D MMM');
const hourLabel = (h: number) => dayjs.utc('2000-01-01').hour(h).format('h A');

type Notice = { kind: 'ok' | 'error'; text: string };
type Access = TeamMember['permission'];

const accessText = (permission: Access) =>
  permission === 'manage' ? 'Can manage' : 'Can view';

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

const bookingText = (r: Reservation, zone: string) =>
  r.status === 'held' && r.holdExpiresAt
    ? `Held until ${clock(r.holdExpiresAt, zone)}`
    : 'Booked';

/**
 * A provider's week on the Reservation API: opening hours and the visits
 * booked in them, as a week grid (wide screens) or an agenda, plus adding
 * and withdrawing opening hours. Times show in the calendar owner's zone.
 *
 * Team: a provider lets other providers view ("Can view") or also edit
 * ("Can manage") their calendar; a member picks the shared calendar in
 * "Calendar". The API enforces the permission; the page only hides what
 * the member cannot do.
 */
export default function ProviderSchedule() {
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('md'));
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const [calendars, setCalendars] = useState<SharedCalendar[]>([]);
  /** The provider id of a shared calendar; '' for one's own. */
  const [calendarId, setCalendarId] = useState('');
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [teamForm, setTeamForm] = useState<{ handle: string; access: Access }>({
    handle: '',
    access: 'view',
  });
  const [teamNotice, setTeamNotice] = useState<Notice | null>(null);
  const shared = calendars.find((c) => c.provider.id === calendarId);
  const owner = shared?.provider ?? session?.user;
  const canManage = !shared || shared.permission === 'manage';
  const zone = owner?.timezone ?? dayjs.tz.guess();
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date(), zone));
  const [windows, setWindows] = useState<Availability[]>([]);
  const [bookings, setBookings] = useState<Reservation[]>([]);
  const [chosenView, setChosenView] = useState<'week' | 'agenda' | null>(null);
  const view = chosenView ?? (wide ? 'week' : 'agenda');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [form, setForm] = useState({ date: '', from: '09:00', to: '12:00' });
  const isProvider = session?.user.role === 'provider';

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
    setWindows([]);
    setBookings([]);
    setNotice(null);
    setCalendars([]);
    setCalendarId('');
    setTeam([]);
    setTeamNotice(null);
  };

  const load = useCallback(async () => {
    const onCalendar = calendarId
      ? { params: { query: { providerId: calendarId } } }
      : undefined;
    const [w, r] = await Promise.all([
      api.GET('/availability', onCalendar),
      api.GET('/reservations', onCalendar),
    ]);
    if (w.response.status === 401 || r.response.status === 401) {
      signOut('local');
      return;
    }
    if (w.response.status === 404 || r.response.status === 404) {
      // The owner removed us from their team meanwhile.
      setCalendars((list) => list.filter((c) => c.provider.id !== calendarId));
      setCalendarId('');
      setNotice({
        kind: 'error',
        text: 'That calendar is no longer shared with you.',
      });
      return;
    }
    setWindows(w.data ?? []);
    setBookings(
      (r.data ?? []).filter(
        (x) => x.status === 'held' || x.status === 'confirmed'
      )
    );
  }, [calendarId]);

  /** Calendars shared with me and my own team; the schedule works without them. */
  const loadTeam = useCallback(async () => {
    const [c, t] = await Promise.all([
      api.GET('/team/calendars'),
      api.GET('/team'),
    ]);
    setCalendars(c.data ?? []);
    setTeam(t.data ?? []);
  }, []);

  useEffect(() => {
    if (!session || !isProvider) return;
    api.signIn(session.token);
    loadTeam().catch(() => undefined);
  }, [session, isProvider, loadTeam]);

  useEffect(() => {
    if (!session || !isProvider) return;
    api.signIn(session.token);
    setWeekStart(mondayOf(new Date(), zone));
    load().catch(() =>
      setNotice({
        kind: 'error',
        text: 'The booking service cannot be reached. Check your connection.',
      })
    );
    // zone follows calendarId, which load already depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, isProvider, load]);

  const dates = useMemo(() => weekDates(weekStart), [weekStart]);
  const placedWindows = useMemo(
    () => placeWeek(windows, weekStart, zone),
    [windows, weekStart, zone]
  );
  const placedBookings = useMemo(
    () => placeWeek(bookings, weekStart, zone),
    [bookings, weekStart, zone]
  );
  const [firstHour, lastHour] = hourRange([
    ...placedWindows,
    ...placedBookings,
  ]);
  const weekWindows = windows.filter((w) =>
    placedWindows.some((p) => p.item.id === w.id)
  );

  if (!session) {
    return (
      <>
        <Typography component="h1" variant="h4">
          Your schedule
        </Typography>
        <SignIn
          title="Sign in as a provider"
          role="provider"
          accounts={[
            { handle: 'provider1', label: 'Provider A' },
            { handle: 'provider2', label: 'Provider B' },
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

  if (!isProvider) {
    return (
      <>
        <Typography component="h1" variant="h4">
          Your schedule
        </Typography>
        <Typography sx={{ mt: 2 }}>
          This page is for providers. You are signed in as{' '}
          {session.user.displayName}.
        </Typography>
        <Button variant="outlined" sx={{ mt: 2 }} onClick={() => signOut()}>
          Sign out
        </Button>
      </>
    );
  }

  const publish = async (event: FormEvent) => {
    event.preventDefault();
    setNotice(null);
    if (!form.date || !form.from || !form.to) {
      setNotice({ kind: 'error', text: 'Choose a date, a start and an end.' });
      return;
    }
    const startsAt = dayjs.tz(`${form.date}T${form.from}`, zone);
    const endsAt = dayjs.tz(`${form.date}T${form.to}`, zone);
    if (!endsAt.isAfter(startsAt)) {
      setNotice({ kind: 'error', text: 'The end must be after the start.' });
      return;
    }
    const res = await api
      .POST('/availability', {
        params: { query: calendarId ? { providerId: calendarId } : {} },
        body: {
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
          timezone: zone,
        },
      })
      .catch(() => null);
    if (!res) {
      setNotice({
        kind: 'error',
        text: 'Not published: the booking service cannot be reached.',
      });
      return;
    }
    if (!res.data) {
      const status = res.response.status;
      const problems =
        res.error && 'message' in res.error && Array.isArray(res.error.message)
          ? (res.error.message as string[]).join('; ')
          : '';
      setNotice({
        kind: 'error',
        text:
          status === 409
            ? shared
              ? 'Not published: it overlaps opening hours already on this calendar.'
              : 'Not published: it overlaps opening hours you already have.'
            : status === 403 || status === 404
              ? 'Not published: you can no longer change this calendar.'
              : `Not published: ${problems || 'the times were not accepted.'}`,
      });
      return;
    }
    setNotice({
      kind: 'ok',
      text: `Published ${dayLabel(form.date)}, ${span(res.data.startsAt, res.data.endsAt, zone)} (${res.data.slotCount} times).`,
    });
    setWeekStart(mondayOf(startsAt.toDate(), zone));
    await load();
  };

  const withdraw = async (w: Availability) => {
    setNotice(null);
    const label = `${dayjs(w.startsAt).tz(zone).format('ddd D MMM')}, ${span(w.startsAt, w.endsAt, zone)}`;
    const res = await api
      .DELETE('/availability/{availabilityId}', {
        params: {
          path: { availabilityId: w.id },
          query: calendarId ? { providerId: calendarId } : {},
        },
      })
      .catch(() => null);
    if (!res || !res.response.ok) {
      setNotice({
        kind: 'error',
        text:
          res?.response.status === 409
            ? `Not withdrawn: someone has booked a time in ${label}.`
            : `${label} could not be withdrawn.`,
      });
      return;
    }
    setNotice({ kind: 'ok', text: `Withdrawn ${label}.` });
    await load();
  };

  const addMember = async (event: FormEvent) => {
    event.preventDefault();
    setTeamNotice(null);
    const handle = teamForm.handle.trim().toLowerCase();
    if (!handle) {
      setTeamNotice({ kind: 'error', text: "Enter the provider's handle." });
      return;
    }
    const res = await api
      .PUT('/team/{handle}', {
        params: { path: { handle } },
        body: { permission: teamForm.access },
      })
      .catch(() => null);
    if (!res?.data) {
      const status = res?.response.status;
      setTeamNotice({
        kind: 'error',
        text:
          status === 404
            ? `No provider has the handle ${handle}.`
            : status === 422
              ? 'That is you: your own calendar is always yours.'
              : status === 400
                ? 'A handle has 3 to 32 lowercase letters, digits, - or _.'
                : 'Not saved: the booking service cannot be reached.',
      });
      return;
    }
    const verb = res.data.permission === 'manage' ? 'manage' : 'view';
    setTeamNotice({
      kind: 'ok',
      text: `${res.data.member.displayName} can now ${verb} your calendar.`,
    });
    setTeamForm({ handle: '', access: 'view' });
    await loadTeam();
  };

  const removeMember = async (m: TeamMember) => {
    setTeamNotice(null);
    const res = await api
      .DELETE('/team/{handle}', {
        params: { path: { handle: m.member.handle } },
      })
      .catch(() => null);
    if (!res?.response.ok && res?.response.status !== 404) {
      setTeamNotice({
        kind: 'error',
        text: `${m.member.displayName} could not be removed.`,
      });
      return;
    }
    setTeamNotice({
      kind: 'ok',
      text: `${m.member.displayName} no longer has access to your calendar.`,
    });
    await loadTeam();
  };

  const gridHeight = (lastHour - firstHour) * HOUR_PX;
  const y = (min: number) => ((min - firstHour * 60) * HOUR_PX) / 60;
  const segmentsOn = <T extends { startsAt: string; endsAt: string }>(
    list: Segment<T>[],
    day: number
  ) => list.filter((s) => s.day === day);

  const weekGrid = (
    <Box
      role="region"
      aria-label="Week"
      // Scrolls sideways on narrow screens: reachable by keyboard.
      tabIndex={0}
      // Room below the grid for the last hour's label.
      sx={{ overflowX: 'auto', mt: 2, pb: 1.5 }}
    >
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: '56px repeat(7, minmax(88px, 1fr))',
          minWidth: 56 + 7 * 88,
        }}
      >
        <Box aria-hidden="true" />
        {dates.map((date) => (
          <Typography
            key={date}
            id={`day-${date}`}
            component="h3"
            variant="subtitle2"
            sx={{
              textAlign: 'center',
              py: 1,
              borderBottom: 1,
              borderColor: 'divider',
            }}
          >
            {dayLabel(date)}
          </Typography>
        ))}
        <Box
          aria-hidden="true"
          sx={{ position: 'relative', height: gridHeight }}
        >
          {Array.from({ length: lastHour - firstHour + 1 }, (_, i) => (
            <Typography
              key={i}
              variant="caption"
              data-hour={firstHour + i}
              sx={{
                position: 'absolute',
                top: i * HOUR_PX,
                right: 8,
                transform: 'translateY(-50%)',
                color: 'text.secondary',
              }}
            >
              {hourLabel(firstHour + i)}
            </Typography>
          ))}
        </Box>
        {dates.map((date, day) => (
          <Box
            key={date}
            component="ul"
            aria-labelledby={`day-${date}`}
            data-day={date}
            sx={{
              position: 'relative',
              height: gridHeight,
              m: 0,
              p: 0,
              listStyle: 'none',
              borderLeft: 1,
              borderColor: 'divider',
              backgroundImage: `repeating-linear-gradient(to bottom, ${theme.palette.divider} 0 1px, transparent 1px ${HOUR_PX}px)`,
            }}
          >
            {segmentsOn(placedWindows, day).map((s) => (
              <Box
                component="li"
                key={`w-${s.item.id}-${day}`}
                data-kind="window"
                sx={{
                  position: 'absolute',
                  top: y(s.startMin),
                  height: y(s.endMin) - y(s.startMin),
                  left: 0,
                  right: 0,
                  // Light: pale cobalt with dark text; dark: the reverse.
                  backgroundColor:
                    theme.palette.mode === 'dark' ? brand['900'] : brand['50'],
                  borderTop: `2px solid ${theme.palette.primary.main}`,
                  color:
                    theme.palette.mode === 'dark' ? brand['50'] : brand['800'],
                  fontSize: 12,
                  px: 0.5,
                  overflow: 'hidden',
                }}
              >
                Open {span(s.item.startsAt, s.item.endsAt, zone)}
              </Box>
            ))}
            {segmentsOn(placedBookings, day).map((s) => (
              <Box
                component="li"
                key={`b-${s.item.id}-${day}`}
                data-kind="booking"
                sx={{
                  position: 'absolute',
                  top: y(s.startMin),
                  height: y(s.endMin) - y(s.startMin),
                  left: `calc(${(s.lane / s.lanes) * 100}% + 12px)`,
                  width: `calc(${100 / s.lanes}% - 14px)`,
                  borderRadius: 1,
                  fontSize: 12,
                  lineHeight: '16px',
                  px: 0.5,
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  ...(s.item.status === 'held'
                    ? {
                        bgcolor: '#FFF4E5',
                        color: '#5C3300',
                        border: '1px dashed #8A4B00',
                      }
                    : {
                        bgcolor: 'primary.main',
                        color: 'primary.contrastText',
                      }),
                }}
              >
                {clock(s.item.startsAt, zone)} {bookingText(s.item, zone)}
              </Box>
            ))}
          </Box>
        ))}
      </Box>
    </Box>
  );

  const agendaDays = dates
    .map((date, day) => ({
      date,
      items: [
        ...segmentsOn(placedWindows, day).map((s) => ({
          key: `w-${s.item.id}`,
          at: s.startMin,
          text: `${span(s.item.startsAt, s.item.endsAt, zone)} · Open for booking (${s.item.slotCount} times)`,
        })),
        ...segmentsOn(placedBookings, day).map((s) => ({
          key: `b-${s.item.id}`,
          at: s.startMin + 0.5,
          text: `${span(s.item.startsAt, s.item.endsAt, zone)} · ${bookingText(s.item, zone)}`,
        })),
      ].sort((a, b) => a.at - b.at),
    }))
    .filter((d) => d.items.length > 0);

  const agenda = (
    <Box component="section" aria-label="Agenda" sx={{ mt: 2 }}>
      {agendaDays.length === 0 && <Typography>Nothing this week.</Typography>}
      {agendaDays.map((d) => (
        <Box key={d.date} sx={{ mt: 2 }}>
          <Typography
            component="h3"
            variant="subtitle1"
            id={`agenda-${d.date}`}
          >
            {dayLabel(d.date)}
          </Typography>
          <List dense aria-labelledby={`agenda-${d.date}`}>
            {d.items.map((item) => (
              <ListItem key={item.key} divider>
                <ListItemText primary={item.text} />
              </ListItem>
            ))}
          </List>
        </Box>
      ))}
    </Box>
  );

  return (
    <>
      <Typography component="h1" variant="h4">
        Your schedule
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
        <Button variant="text" onClick={() => signOut('everywhere')}>
          Sign out everywhere
        </Button>
      </Stack>

      {calendars.length > 0 && (
        <TextField
          select
          label="Calendar"
          value={calendarId}
          onChange={(e) => {
            setNotice(null);
            setCalendarId(e.target.value);
          }}
          SelectProps={{ native: true }}
          InputLabelProps={{ shrink: true }}
          sx={{ mt: 2, minWidth: 280 }}
        >
          <option value="">Your calendar</option>
          {calendars.map((c) => (
            <option key={c.provider.id} value={c.provider.id}>
              {c.provider.displayName} ({accessText(c.permission).toLowerCase()}
              )
            </option>
          ))}
        </TextField>
      )}
      {shared && (
        <Typography sx={{ mt: 1 }} id="shared-calendar">
          You are working on {shared.provider.displayName}'s calendar.{' '}
          {canManage
            ? 'You can add and withdraw opening hours.'
            : 'You can view it but not change it.'}
        </Typography>
      )}

      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        sx={{ mt: 3, flexWrap: 'wrap', gap: 1 }}
      >
        <Typography component="h2" variant="h6">
          Week of {dayLabel(dates[0])} – {dayLabel(dates[6])}
        </Typography>
        <Typography variant="body2">Times in {zoneName(zone)}</Typography>
      </Stack>
      <Stack
        direction="row"
        sx={{ mt: 1, flexWrap: 'wrap', gap: 1 }}
        alignItems="center"
      >
        <Button
          variant="outlined"
          onClick={() =>
            setWeekStart(
              dayjs.utc(weekStart).subtract(7, 'day').format('YYYY-MM-DD')
            )
          }
        >
          Previous week
        </Button>
        <Button
          variant="outlined"
          onClick={() => setWeekStart(mondayOf(new Date(), zone))}
        >
          This week
        </Button>
        <Button
          variant="outlined"
          onClick={() =>
            setWeekStart(
              dayjs.utc(weekStart).add(7, 'day').format('YYYY-MM-DD')
            )
          }
        >
          Next week
        </Button>
        <ToggleButtonGroup
          exclusive
          size="small"
          aria-label="View"
          value={view}
          onChange={(_, v) => v && setChosenView(v)}
          sx={{ ml: { md: 'auto' } }}
        >
          <ToggleButton value="week">Week</ToggleButton>
          <ToggleButton value="agenda">Agenda</ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      {view === 'week' ? weekGrid : agenda}

      <Box id="schedule-notice" aria-live="polite" sx={{ mt: 2 }}>
        {notice && (
          <Alert severity={notice.kind === 'ok' ? 'success' : 'warning'}>
            {notice.text}
          </Alert>
        )}
      </Box>

      {canManage ? (
        <Box
          component="form"
          onSubmit={publish}
          aria-labelledby="add-hours"
          sx={{ mt: 4 }}
        >
          <Typography id="add-hours" component="h2" variant="h6">
            Add opening hours
          </Typography>
          <Stack
            direction="row"
            sx={{ mt: 2, flexWrap: 'wrap', gap: 2 }}
            alignItems="center"
          >
            <TextField
              label="Date"
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              InputLabelProps={{ shrink: true }}
              inputProps={{ min: dayjs().tz(zone).format('YYYY-MM-DD') }}
            />
            <TextField
              label="From"
              type="time"
              value={form.from}
              onChange={(e) => setForm({ ...form, from: e.target.value })}
              InputLabelProps={{ shrink: true }}
              inputProps={{ step: 900 }}
            />
            <TextField
              label="To"
              type="time"
              value={form.to}
              onChange={(e) => setForm({ ...form, to: e.target.value })}
              InputLabelProps={{ shrink: true }}
              inputProps={{ step: 900 }}
            />
            <Button type="submit" variant="contained">
              Publish
            </Button>
          </Stack>
          <Typography variant="body2" sx={{ mt: 1 }}>
            Clients can book each 15 minutes of it. Times in {zoneName(zone)}.
          </Typography>
        </Box>
      ) : (
        <Typography sx={{ mt: 4 }}>
          To add or withdraw opening hours here, ask{' '}
          {shared?.provider.displayName} for “Can manage” access.
        </Typography>
      )}

      <Typography component="h2" variant="h6" sx={{ mt: 4 }} id="week-hours">
        Opening hours this week
      </Typography>
      {weekWindows.length === 0 ? (
        <Typography sx={{ mt: 1 }}>None this week.</Typography>
      ) : (
        <List aria-labelledby="week-hours">
          {weekWindows.map((w) => {
            const label = `${dayjs(w.startsAt).tz(zone).format('ddd D MMM')}, ${span(w.startsAt, w.endsAt, zone)}`;
            return (
              <ListItem key={w.id} divider sx={{ flexWrap: 'wrap', gap: 1 }}>
                <ListItemText
                  primary={label}
                  secondary={`${w.slotCount} times`}
                />
                {canManage && (
                  <Button
                    variant="outlined"
                    color="secondary"
                    size="small"
                    onClick={() => withdraw(w)}
                  >
                    Withdraw<span className="visually-hidden"> {label}</span>
                  </Button>
                )}
              </ListItem>
            );
          })}
        </List>
      )}
      {!shared && (
        <Box component="section" aria-labelledby="team-heading" sx={{ mt: 4 }}>
          <Typography id="team-heading" component="h2" variant="h6">
            Your team
          </Typography>
          <Typography variant="body2" sx={{ mt: 1 }}>
            Providers on your team see your opening hours and bookings. With
            “Can manage” they can also add and withdraw opening hours.
          </Typography>
          {team.length === 0 ? (
            <Typography sx={{ mt: 1 }}>No one is on your team yet.</Typography>
          ) : (
            <List aria-labelledby="team-heading">
              {team.map((m) => (
                <ListItem
                  key={m.member.id}
                  divider
                  sx={{ flexWrap: 'wrap', gap: 1 }}
                >
                  <ListItemText
                    primary={m.member.displayName}
                    secondary={`${m.member.handle} · ${accessText(m.permission)}`}
                  />
                  <Button
                    variant="outlined"
                    color="secondary"
                    size="small"
                    onClick={() => removeMember(m)}
                  >
                    Remove
                    <span className="visually-hidden">
                      {' '}
                      {m.member.displayName}
                    </span>
                  </Button>
                </ListItem>
              ))}
            </List>
          )}
          <Box
            component="form"
            onSubmit={addMember}
            aria-label="Add or change a team member"
            sx={{ mt: 2 }}
          >
            <Stack
              direction="row"
              sx={{ flexWrap: 'wrap', gap: 2 }}
              alignItems="flex-start"
            >
              <TextField
                label="Provider handle"
                value={teamForm.handle}
                onChange={(e) =>
                  setTeamForm({ ...teamForm, handle: e.target.value })
                }
                helperText="For example provider2"
                inputProps={{ autoCapitalize: 'none', spellCheck: false }}
              />
              <TextField
                select
                label="Access"
                value={teamForm.access}
                onChange={(e) =>
                  setTeamForm({ ...teamForm, access: e.target.value as Access })
                }
                SelectProps={{ native: true }}
                InputLabelProps={{ shrink: true }}
              >
                <option value="view">Can view</option>
                <option value="manage">Can manage</option>
              </TextField>
              <Button type="submit" variant="contained" sx={{ mt: 1 }}>
                Save access
              </Button>
            </Stack>
          </Box>
          <Box id="team-notice" aria-live="polite" sx={{ mt: 2 }}>
            {teamNotice && (
              <Alert
                severity={teamNotice.kind === 'ok' ? 'success' : 'warning'}
              >
                {teamNotice.text}
              </Alert>
            )}
          </Box>
        </Box>
      )}
    </>
  );
}
