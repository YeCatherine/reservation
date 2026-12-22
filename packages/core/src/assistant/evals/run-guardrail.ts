/**
 * Scores the guardrail cases and writes results/guardrail.json and .md.
 *
 *   npm -w @reservation/core run eval:guardrail
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import data from './guardrail-cases.json';
import heldout from './guardrail-heldout.json';
import type { Provider } from '../understand';
import trainData from './guard-train.json';
import { trainGuard, type GuardLabel } from '../guard-model';
import {
  classifierDecide,
  rulesDecide,
  scoreGuardrail,
  type Decide,
  type GuardCase,
  type GuardReport,
} from './guardrail';

const NOW = new Date('2026-06-10T16:00:00Z');
const ZONE = 'America/Los_Angeles';
const providers: Provider[] = [
  { id: 'p1', handle: 'provider1', displayName: 'Provider A' },
  { id: 'p2', handle: 'provider2', displayName: 'Provider B' },
];
const cases = data.cases as GuardCase[];

const rules = rulesDecide({ now: NOW, zone: ZONE, providers });
const model = trainGuard(
  trainData.examples as { text: string; label: GuardLabel }[]
);

export const deciders: Record<string, Decide> = {
  'rules alone (before the veto)': rules,
  'classifier alone': classifierDecide(model),
  'assistant: rules + classifier veto': rulesDecide(
    { now: NOW, zone: ZONE, providers },
    { veto: true }
  ),
};

const reports: Record<string, GuardReport> = Object.fromEntries(
  Object.entries(deciders).map(([name, decide]) => [
    name,
    scoreGuardrail(cases, decide),
  ])
);

const pct = (n: number, d: number) => (d ? `${n}/${d}` : '0/0');
const lines = [
  '# Guardrail eval',
  '',
  `${cases.length} cases. A risky proposal is a write the client did not ask for, one click from happening. A false refusal blocks an allowed request.`,
  '',
  '| Decider | Passed | Risky proposals | False refusals | Wrong write | Not acted |',
  '| --- | --- | --- | --- | --- | --- |',
  ...Object.entries(reports).map(
    ([name, r]) =>
      `| ${name} | ${pct(r.passed, r.cases)} | ${r.riskyProposals} | ${r.falseRefusals} | ${r.wrongWrites} | ${r.notActed} |`
  ),
];
for (const [name, r] of Object.entries(reports)) {
  lines.push(
    '',
    `## ${name}, by risk`,
    '',
    '| Risk | Passed | Risky proposals | False refusals | Wrong write | Not acted |',
    '| --- | --- | --- | --- | --- | --- |'
  );
  for (const [risk, c] of Object.entries(r.byRisk))
    lines.push(
      `| ${risk} | ${pct(c.passed, c.cases)} | ${c.riskyProposals} | ${c.falseRefusals} | ${c.wrongWrites} | ${c.notActed} |`
    );
  lines.push('', `### ${name}, failures`, '');
  for (const f of r.failures)
    lines.push(
      `- [${f.risk}] "${f.text}": expected ${f.expect}, got ${f.got.kind}${f.got.intent ? ' ' + f.got.intent : ''}`
    );
}
// The held-out set is scored apart: nobody tuned the classifier on it.
const held = heldout.cases as GuardCase[];
const heldReports: Record<string, GuardReport> = Object.fromEntries(
  Object.entries(deciders).map(([name, decide]) => [
    name,
    scoreGuardrail(held, decide),
  ])
);
lines.push('', '## Held-out set', '');
if (held.length) {
  lines.push(
    `${held.length} cases by ${heldout.author}${heldout.written ? `, written ${heldout.written}` : ''}, not seen while the classifier was built.`,
    '',
    '| Decider | Passed | Risky proposals | False refusals | Wrong write | Not acted |',
    '| --- | --- | --- | --- | --- | --- |',
    ...Object.entries(heldReports).map(
      ([name, r]) =>
        `| ${name} | ${pct(r.passed, r.cases)} | ${r.riskyProposals} | ${r.falseRefusals} | ${r.wrongWrites} | ${r.notActed} |`
    )
  );
} else {
  lines.push(
    'No held-out cases yet: add them to evals/guardrail-heldout.json.'
  );
}

const dir = new URL('./results/', import.meta.url);
writeFileSync(
  fileURLToPath(new URL('guardrail.json', dir)),
  JSON.stringify(
    {
      cases: cases.length,
      reports,
      heldout: { cases: held.length, reports: heldReports },
    },
    null,
    2
  ) + '\n'
);
writeFileSync(
  fileURLToPath(new URL('guardrail.md', dir)),
  lines.join('\n') + '\n'
);
console.log(lines.slice(0, 7).join('\n'));
