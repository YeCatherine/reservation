import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileTokens } from '../../src/tokens/compile';

const webDir = join(__dirname, '../../src/web');
const css = readFileSync(join(webDir, 'styles.css'), 'utf8');
const tokensCss = compileTokens('test').css;

/** Rule blocks as [selector, body], ignoring @keyframes contents. */
function rules(source: string): Array<[string, string]> {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: Array<[string, string]> = [];
  for (const match of withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    out.push([match[1].trim().replace(/\s+/g, ' '), match[2]]);
  }
  return out;
}

describe('web styles use tokens only', () => {
  it('every var() it reads is defined by tokens.css or locally', () => {
    const defined = new Set(
      [...tokensCss.matchAll(/(--forma-[a-z0-9-]+):/g)].map((m) => m[1])
    );
    const local = new Set([...css.matchAll(/(--_[a-z-]+):/g)].map((m) => m[1]));
    const used = [...css.matchAll(/var\((--[a-z0-9_-]+)/g)].map((m) => m[1]);
    const missing = used.filter(
      (name) => !defined.has(name) && !local.has(name)
    );
    expect([...new Set(missing)]).toEqual([]);
  });

  it('has no literal colours (they must come from tokens)', () => {
    const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(body.match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/gi)).toBeNull();
  });

  it('no MUI or other UI library is imported by Forma web components', () => {
    for (const file of readdirSync(webDir).filter((f) => f.endsWith('.tsx'))) {
      const source = readFileSync(join(webDir, file), 'utf8');
      const imports = [...source.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
      const external = imports.filter((s) => !s.startsWith('.'));
      expect(
        external.every((s) => s === 'react' || s === 'react-dom'),
        file
      ).toBe(true);
    }
  });
});

describe('visible focus', () => {
  it('a :focus-visible ring uses the focus ring width, colour and offset tokens', () => {
    const ring = rules(css).find(([selector]) =>
      selector.includes('.forma-focusable:focus-visible')
    );
    expect(ring).toBeDefined();
    const body = ring![1];
    expect(body).toMatch(
      /outline:\s*var\(--forma-component-focus-ring-width\)\s+solid\s+var\(--forma-component-focus-ring-color\)/
    );
    expect(body).toMatch(
      /outline-offset:\s*var\(--forma-component-focus-ring-offset\)/
    );
  });

  it('every interactive element the components render is .forma-focusable', () => {
    const missing: string[] = [];
    for (const file of readdirSync(webDir).filter((f) => f.endsWith('.tsx'))) {
      const source = readFileSync(join(webDir, file), 'utf8');
      for (const match of source.matchAll(
        /<(button|input|select|a)\b(?:[^>]|=>)*?(?<!=)>/g
      )) {
        if (!match[0].includes('forma-focusable'))
          missing.push(`${file}: ${match[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe('reduced motion', () => {
  it('stops every animation declared in the stylesheet', () => {
    const animated = rules(css)
      .filter(
        ([selector, body]) =>
          !selector.startsWith('@') && /animation:/.test(body)
      )
      .flatMap(([selector]) => selector.split(',').map((s) => s.trim()));
    const reduced = css.slice(
      css.indexOf('@media (prefers-reduced-motion: reduce)')
    );
    expect(reduced.length).toBeLessThan(css.length);
    const stopped = rules(reduced)[0];
    expect(stopped[1]).toMatch(/animation:\s*none/);
    const stoppedSelectors = stopped[0]
      .replace(/^@media[^{]*\{?/, '')
      .split(',')
      .map((s) => s.trim());
    expect(
      animated.filter((s) => !stoppedSelectors.includes(s)),
      stoppedSelectors.join('|')
    ).toEqual([]);
  });

  it('transitions read motion duration tokens, which tokens.css zeroes', () => {
    const transitions = [...css.matchAll(/transition:([^;]+);/g)].map(
      (m) => m[1]
    );
    expect(transitions.length).toBeGreaterThan(0);
    for (const value of transitions)
      expect(value).toMatch(/var\(--forma-motion-duration/);
    const reducedTokens = tokensCss.slice(
      tokensCss.indexOf('@media (prefers-reduced-motion: reduce)')
    );
    expect(reducedTokens).toMatch(/--forma-motion-duration:\s*0ms/);
    expect(reducedTokens).toMatch(/--forma-motion-duration-fast:\s*0ms/);
  });
});

describe('target sizes', () => {
  it('controls reach the 44px web minimum via height or a hit-area pseudo element', () => {
    const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(body).toMatch(
      /\.forma-button\s*\{[^}]*min-height:\s*var\(--forma-component-button-height-md\)/
    );
    expect(body).toMatch(
      /min-height:\s*var\(--forma-component-button-min-target\)/
    );
    expect(body).toMatch(
      /min-height:\s*var\(--forma-component-chip-min-target\)/
    );
    expect(body).toMatch(
      /min-height:\s*var\(--forma-component-checkbox-min-target\)/
    );
  });
});

describe('React 17 compatibility', () => {
  it('never names React 18-only exports statically (webpack 5 rejects them on React 17)', () => {
    const react18Only = [
      'useId',
      'useSyncExternalStore',
      'useTransition',
      'useDeferredValue',
      'useInsertionEffect',
      'startTransition',
    ];
    const offenders: string[] = [];
    for (const file of readdirSync(webDir).filter((f) => /\.tsx?$/.test(f))) {
      const source = readFileSync(join(webDir, file), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      for (const name of react18Only) {
        if (
          new RegExp(
            // React.x, (React as T).x, React['x'] and named imports.
            `React(?:\\s+as\\s+[\\s\\S]{0,80}?\\))?(?:\\.${name}\\b|\\[['"]${name}['"]\\])|import\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from\\s*'react'`
          ).test(source)
        ) {
          offenders.push(`${file}: ${name}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('review fixes in CSS', () => {
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
  it('removes the outline only when :focus-visible is supported and not matched (review 12)', () => {
    expect(body).not.toMatch(/\.forma-focusable:focus\s*\{/);
    expect(body).toMatch(
      /\.forma-focusable:focus:not\(:focus-visible\)\s*\{\s*outline:\s*none/
    );
  });

  it('dialogs and toasts stack above app chrome with z-index tokens (review 3)', () => {
    expect(body).toMatch(
      /\.forma-overlay\s*\{[^}]*z-index:\s*var\(--forma-component-dialog-z-index\)/
    );
    expect(body).toMatch(
      /\.forma-toast-region\s*\{[^}]*z-index:\s*var\(--forma-component-toast-z-index\)/
    );
    const z = (name: string) =>
      Number(new RegExp(`${name}:\\s*(\\d+)`).exec(tokensCss)?.[1]);
    // Above MUI's app bar (1100) and drawer/modal (1200/1300); toasts above dialogs.
    expect(z('--forma-component-dialog-z-index')).toBeGreaterThan(1300);
    expect(z('--forma-component-toast-z-index')).toBeGreaterThan(
      z('--forma-component-dialog-z-index')
    );
  });
});

describe('portable values', () => {
  it('uses flex-start/flex-end, not start/end, for flex alignment (autoprefixer warns)', () => {
    expect(css).not.toMatch(
      /(align-items|align-self|justify-content):\s*(start|end)\b/
    );
  });
});
