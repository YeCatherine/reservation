/**
 * A small text classifier for the guard: multinomial naive Bayes over words
 * and word pairs, with negation marking ("don't cancel" becomes NOT_cancel).
 * It decides only whether a message is a single write (book, move, cancel),
 * a read, or something the assistant must not turn into a write. Dates,
 * times and providers stay with the parser.
 *
 * Chosen to be explainable and deterministic: every prediction is a sum of
 * per-token weights that can be printed, it trains in milliseconds from a
 * JSON file, and it has no dependencies.
 */

export const GUARD_LABELS = [
  'book',
  'move',
  'cancel',
  'read',
  'no-write',
] as const;
export type GuardLabel = (typeof GUARD_LABELS)[number];

const NEGATIONS = new Set(['not', 'no', 'never']);
/** How many words after a negation are marked. */
const NEGATION_SPAN = 3;

export function tokens(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/won't/g, 'will not')
    .replace(/can't/g, 'can not')
    .replace(/n't\b/g, ' not')
    .replace(/'s\b/g, " 's")
    .replace(/\d+([:.]\d+)?/g, '<num>')
    .split(/[^a-z<>'_]+/)
    .filter(Boolean);
  const marked: string[] = [];
  let negated = 0;
  for (const w of words) {
    if (NEGATIONS.has(w)) {
      marked.push(w);
      negated = NEGATION_SPAN;
    } else if (negated > 0) {
      marked.push('NOT_' + w);
      negated--;
    } else marked.push(w);
  }
  const pairs = marked.slice(1).map((w, i) => `${marked[i]} ${w}`);
  return [...marked, ...pairs];
}

export type GuardPrediction = { label: GuardLabel; probability: number };
export interface GuardModel {
  predict(text: string): GuardPrediction;
}

/**
 * Trains with add-one smoothing and equal class priors, so the share of each
 * label in the training file does not tilt the decision.
 */
export function trainGuard(
  examples: { text: string; label: GuardLabel }[]
): GuardModel {
  const counts = new Map<GuardLabel, Map<string, number>>();
  const totals = new Map<GuardLabel, number>();
  const vocab = new Set<string>();
  for (const label of GUARD_LABELS) {
    counts.set(label, new Map());
    totals.set(label, 0);
  }
  for (const { text, label } of examples) {
    const c = counts.get(label)!;
    for (const t of tokens(text)) {
      c.set(t, (c.get(t) ?? 0) + 1);
      totals.set(label, totals.get(label)! + 1);
      vocab.add(t);
    }
  }
  const labels = GUARD_LABELS.filter((l) => totals.get(l)! > 0);
  return {
    predict(text) {
      const ts = tokens(text).filter((t) => vocab.has(t));
      const scores = labels.map((label) => {
        const c = counts.get(label)!;
        const denom = totals.get(label)! + vocab.size;
        return ts.reduce(
          (s, t) => s + Math.log(((c.get(t) ?? 0) + 1) / denom),
          0
        );
      });
      const max = Math.max(...scores);
      const exp = scores.map((s) => Math.exp(s - max));
      const sum = exp.reduce((a, b) => a + b, 0);
      let best = 0;
      for (let i = 1; i < labels.length; i++) if (exp[i] > exp[best]) best = i;
      return { label: labels[best], probability: exp[best] / sum };
    },
  };
}
