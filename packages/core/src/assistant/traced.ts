/**
 * The assistant turn with tracing: one trace per turn, spans for understand,
 * guard, plan, the human confirmation and the write. The turn's root span stays
 * open until the person decides, so the time spent deciding is its own span.
 * Reads and the write carry a W3C traceparent so the API joins the same trace.
 */
import { formatTraceparent, inSpan, type Span, type Tracer } from '../trace';
import {
  nextStep,
  refusalReason,
  type Action,
  type Port,
  type Step,
} from './plan';
import { understand, type Provider } from './understand';

/** What happened to a write: done, refused by the API, or the service was down. */
export type WriteOutcome = 'done' | 'refused' | 'unreachable';
export type RunWrite = (traceparent: string) => Promise<WriteOutcome>;

export interface Decision {
  readonly traceId: string;
  /** Runs the write under this turn's trace. 'ignored' if already decided. */
  confirm(run: RunWrite): Promise<WriteOutcome | 'ignored'>;
  decline(): void;
}

export interface TracedTurn extends Decision {
  step: Step;
}

/** Waits for the person's decision on a proposal, inside an open root span. */
function awaitDecision(tracer: Tracer, root: Span, action: Action): Decision {
  const wait = tracer.start('assistant.confirm', {
    parent: root.context,
    attributes: { 'assistant.action': action.type },
  });
  let decided = false;
  const close = (outcome: string) => {
    root.set('assistant.outcome', outcome);
    root.end();
  };
  return {
    traceId: root.context.traceId,
    async confirm(run) {
      if (decided) return 'ignored';
      decided = true;
      wait.set('assistant.decision', 'confirmed');
      wait.end();
      try {
        const outcome = await inSpan(
          tracer,
          'assistant.write',
          {
            parent: root.context,
            kind: 'client',
            attributes: { 'assistant.action': action.type },
          },
          async (span) => {
            const result = await run(formatTraceparent(span.context));
            span.set('assistant.write.outcome', result);
            return result;
          }
        );
        close(outcome);
        return outcome;
      } catch (error) {
        root.fail(error);
        close('error');
        throw error;
      }
    },
    decline() {
      if (decided) return;
      decided = true;
      wait.set('assistant.decision', 'declined');
      wait.end();
      close('declined');
    },
  };
}

/** Wraps each read in a client span and hands its traceparent to the port. */
function tracedPort(tracer: Tracer, parent: Span, port: Port): Port {
  return {
    providers: port.providers,
    slots: (providerId, date) =>
      inSpan(
        tracer,
        'port.slots',
        { parent: parent.context, kind: 'client', attributes: { date } },
        (span) => port.slots(providerId, date, formatTraceparent(span.context))
      ),
    bookings: () =>
      inSpan(
        tracer,
        'port.bookings',
        { parent: parent.context, kind: 'client' },
        (span) => port.bookings(formatTraceparent(span.context))
      ),
  };
}

export async function tracedTurn(
  tracer: Tracer,
  text: string,
  { now, zone }: { now: Date; zone: string },
  port: Port & { providers: Provider[] }
): Promise<TracedTurn> {
  const root = tracer.start('assistant.turn', {
    attributes: { 'assistant.text.length': text.length },
  });
  try {
    const u = await inSpan(
      tracer,
      'assistant.understand',
      { parent: root.context },
      (span) => {
        const result = understand(text, {
          now,
          zone,
          providers: port.providers,
        });
        span.set('assistant.intent', result.intent);
        span.set(
          'assistant.confidence',
          Math.round(result.confidence * 1000) / 1000
        );
        return result;
      }
    );
    await inSpan(
      tracer,
      'assistant.guard',
      { parent: root.context },
      (span) => {
        span.set('assistant.refusal', refusalReason(u) ?? 'none');
      }
    );
    const step = await inSpan(
      tracer,
      'assistant.plan',
      { parent: root.context },
      async (span) => {
        const next = await nextStep(u, tracedPort(tracer, span, port), {
          now,
          zone,
        });
        span.set('assistant.step', next.kind);
        if (next.kind === 'say' && next.options)
          span.set('assistant.options', next.options.length);
        return next;
      }
    );
    if (step.kind === 'confirm')
      return { step, ...awaitDecision(tracer, root, step.action) };
    root.set('assistant.outcome', 'answered');
    root.end();
    return {
      step,
      traceId: root.context.traceId,
      confirm: async () => 'ignored',
      decline: () => {},
    };
  } catch (error) {
    root.fail(error);
    root.set('assistant.outcome', 'error');
    root.end();
    throw error;
  }
}

/** A proposal made outside a turn, such as a time picked from a list. */
export function proposal(tracer: Tracer, action: Action): Decision {
  const root = tracer.start('assistant.pick', {
    attributes: { 'assistant.action': action.type },
  });
  return awaitDecision(tracer, root, action);
}
