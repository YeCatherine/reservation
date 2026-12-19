import { Button, Card, FormaText, Input } from '@forma/ui/native';
import { router } from 'expo-router';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { dayjs } from '../src/time';
import {
  nextStep,
  type Action,
  type FreeSlot,
  type Port,
  type Step,
} from '../../src/assistant/plan';
import { understand, type Provider } from '../../src/assistant/understand';
import { api } from '../src/api';
import { useSession } from '../src/useSession';

type Line = { id: number; from: 'you' | 'assistant'; text: string };

const newKey = () =>
  globalThis.crypto?.randomUUID?.() ??
  'm-' + Date.now() + '-' + Math.random().toString(36).slice(2);

/**
 * The booking assistant, sharing its understanding and planning with the
 * web (src/assistant). It never writes on its own: each change is a
 * proposal with Confirm and Not now.
 */
export default function Assistant() {
  const { session } = useSession();
  const zone = session?.user.timezone ?? 'UTC';
  const [providers, setProviders] = useState<Provider[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [step, setStep] = useState<Step | null>(null);
  const [busy, setBusy] = useState(false);
  const proposal = useRef<ComponentRef<typeof View>>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!session) router.replace('/');
    else
      void api
        .GET('/providers')
        .then(({ data }) => setProviders((data ?? []) as Provider[]));
  }, [session]);

  // A proposal gets screen-reader focus, so Confirm is the next thing heard.
  useEffect(() => {
    if (step?.kind !== 'confirm' || !proposal.current) return;
    const node = findNodeHandle(proposal.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, [step]);

  const say = (from: Line['from'], text: string) => {
    setLines((all) => [...all, { id: ++seq.current, from, text }]);
    if (from === 'assistant') AccessibilityInfo.announceForAccessibility(text);
  };

  const port: Port = useMemo(
    () => ({
      providers,
      slots: async (providerId, date) => {
        const from = dayjs.tz(date, zone);
        const { data } = await api.GET('/providers/{providerId}/slots', {
          params: {
            path: { providerId },
            query: {
              from: from.toISOString(),
              to: from.add(1, 'day').toISOString(),
            },
          },
        });
        return (data ?? []) as FreeSlot[];
      },
      bookings: async () =>
        ((await api.GET('/reservations')).data ?? []) as never,
    }),
    [providers, zone]
  );

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    say('you', text);
    setDraft('');
    setBusy(true);
    try {
      const now = new Date();
      const next = await nextStep(
        understand(text, { now, zone, providers }),
        port,
        { now, zone }
      );
      setStep(next);
      say('assistant', next.text);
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
    const providerId =
      providers.find((p) => step?.text.includes(p.displayName))?.id ??
      providers[0]?.id;
    const next: Step = {
      kind: 'confirm',
      text:
        'Book ' +
        dayjs(slot.startsAt).tz(zone).format('dddd D MMMM, HH:mm') +
        '?',
      action: { type: 'book', slot, providerId },
    };
    setStep(next);
    say('assistant', next.text);
  };

  const run = async (action: Action) => {
    setBusy(true);
    try {
      if (action.type === 'book') {
        const held = await api.POST('/reservations', {
          body: { slotId: action.slot.id, idempotencyKey: newKey() },
        });
        const ok =
          held.data &&
          (held.data.status === 'confirmed' ||
            (
              await api.POST('/reservations/{reservationId}/confirm', {
                params: { path: { reservationId: held.data.id } },
              })
            ).data);
        say(
          'assistant',
          ok ? 'Done: booked.' : 'That time was just taken. Nothing was booked.'
        );
      } else if (action.type === 'cancel') {
        const res = await api.POST('/reservations/{reservationId}/cancel', {
          params: { path: { reservationId: action.booking.id } },
        });
        say(
          'assistant',
          res.data
            ? 'Done: cancelled.'
            : 'It could not be cancelled. Nothing changed.'
        );
      } else {
        const res = await api.POST('/reservations/{reservationId}/reschedule', {
          params: { path: { reservationId: action.booking.id } },
          body: { slotId: action.slot.id },
        });
        say(
          'assistant',
          res.data
            ? 'Done: moved.'
            : 'That time was just taken. Your visit stays where it was.'
        );
      }
    } catch {
      say(
        'assistant',
        'The booking service cannot be reached. Nothing was changed.'
      );
    } finally {
      setStep(null);
      setBusy(false);
    }
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.page}
      // One tap on Send (or Confirm) while the keyboard is up must act, not
      // only close the keyboard.
      keyboardShouldPersistTaps="handled"
    >
      <FormaText variant="caption">
        Ask in your own words. I only change a booking after you confirm it.
      </FormaText>
      <View
        accessibilityLabel="Conversation"
        accessibilityLiveRegion="polite"
        style={styles.log}
      >
        {lines.map((l) => (
          <FormaText
            key={l.id}
            style={l.from === 'you' ? styles.you : undefined}
          >
            {(l.from === 'you' ? 'You: ' : 'Assistant: ') + l.text}
          </FormaText>
        ))}
      </View>
      {step?.kind === 'say' && step.options?.length ? (
        <View style={styles.row} accessibilityLabel="Free times">
          {step.options.map((s) => (
            <Button
              key={s.id}
              variant="secondary"
              size="sm"
              onPress={() => pick(s)}
            >
              {dayjs(s.startsAt).tz(zone).format('HH:mm')}
            </Button>
          ))}
        </View>
      ) : null}
      {step?.kind === 'confirm' && (
        <Card>
          <View
            ref={proposal}
            accessible
            accessibilityLabel={'Proposed change: ' + step.text}
          >
            <FormaText>{step.text}</FormaText>
          </View>
          <View style={styles.row}>
            <Button
              disabled={busy}
              loading={busy}
              onPress={() => void run(step.action)}
            >
              Confirm
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onPress={() => {
                setStep(null);
                say('assistant', 'OK, nothing changed.');
              }}
            >
              Not now
            </Button>
          </View>
        </Card>
      )}
      <Input
        label="Message"
        value={draft}
        onChangeText={setDraft}
        returnKeyType="send"
        onSubmitEditing={() => void send()}
        testID="assistant-message"
      />
      <Button disabled={busy || !draft.trim()} onPress={() => void send()}>
        Send
      </Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12 },
  log: { gap: 8, minHeight: 120 },
  you: { textAlign: 'right' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
