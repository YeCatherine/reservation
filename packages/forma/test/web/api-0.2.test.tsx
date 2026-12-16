import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  Button,
  Chip,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
} from '../../src/web';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const css = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../src/web/styles.css'),
  'utf8'
);

describe('0.2.0: link-capable Button', () => {
  it('href renders a link styled as a button', () => {
    const onPress = vi.fn();
    render(
      <Button href="/books/1" variant="secondary" onPress={onPress}>
        Read
      </Button>
    );
    const link = screen.getByRole('link', { name: 'Read' });
    expect(link.tagName).toBe('A');
    expect(link.getAttribute('href')).toBe('/books/1');
    expect(link.className).toContain('forma-button');
    expect(link.className).toContain('forma-focusable');
    expect(link.dataset.variant).toBe('secondary');
    expect(link.hasAttribute('type')).toBe(false);
    fireEvent.click(link);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('as="a" forwards anchor attributes; disabled links do not navigate', () => {
    render(
      <>
        <Button as="a" href="/x" target="_blank" rel="noopener">
          Open
        </Button>
        <Button href="/y" disabled>
          Gone
        </Button>
      </>
    );
    expect(
      screen.getByRole('link', { name: 'Open' }).getAttribute('target')
    ).toBe('_blank');
    // Without href an <a> is not a link and cannot be followed.
    const gone = screen.getByText('Gone').closest('a')!;
    expect(gone.hasAttribute('href')).toBe(false);
    expect(gone.getAttribute('aria-disabled')).toBe('true');
    expect(screen.queryByRole('link', { name: 'Gone' })).toBeNull();
  });

  it('without href it is still a <button>', () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole('button', { name: 'Save' }).tagName).toBe('BUTTON');
  });
});

describe('0.2.0: state heading level', () => {
  it('defaults to h2 and follows headingLevel', () => {
    render(
      <>
        <EmptyState title="No books" />
        <EmptyState title="Nothing here" headingLevel={3} />
        <ErrorState title="Failed" headingLevel={1} />
      </>
    );
    expect(
      screen.getByRole('heading', { level: 2, name: 'No books' })
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Nothing here' })
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Failed' })
    ).toBeTruthy();
  });
});

describe('0.2.0: Chip and Skeleton forward className, style and attributes', () => {
  it('Chip', () => {
    render(
      <Chip
        label="Fire"
        className="mine"
        style={{ marginInline: 4 }}
        data-testid="chip"
      />
    );
    const chip = screen.getByTestId('chip');
    expect(chip.className).toBe('forma-chip mine');
    expect(chip.style.marginInline).toBe('4px');
  });

  it('Skeleton keeps its own size styles and merges yours', () => {
    render(
      <Skeleton
        height={20}
        className="row"
        style={{ marginBlock: 8 }}
        data-testid="sk"
      />
    );
    const sk = screen.getByTestId('sk');
    expect(sk.className).toBe('forma-skeleton row');
    expect(sk.style.height).toBe('20px');
    expect(sk.style.marginBlock).toBe('8px');
    expect(sk.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('0.2.0: date and time inputs', () => {
  it.each(['date', 'time', 'datetime-local'] as const)('type=%s', (type) => {
    render(<Input label="When" type={type} />);
    expect(screen.getByLabelText('When').getAttribute('type')).toBe(type);
  });
});

describe('0.2.0: chip geometry', () => {
  it('chip is drawn 32px tall with a 44px target', () => {
    expect(css).toMatch(
      /\.forma-chip \{[^}]*min-height: var\(--forma-component-chip-height\)/
    );
    expect(css).toMatch(
      /button\.forma-chip-main::after,\s*\.forma-chip-remove::after \{[^}]*min-height: var\(--forma-component-chip-min-target\)/
    );
  });
});
