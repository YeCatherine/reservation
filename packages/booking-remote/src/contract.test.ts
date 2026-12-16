import { describe, expect, it } from 'vitest';
import { CONTRACT_VERSION, incompatibility, majorOf } from './contract';

const remote = (contractVersion: unknown, mount: unknown = () => ({})) => ({
  contractVersion,
  remoteVersion: '1.0.0',
  mount,
});

describe('contract versions', () => {
  it('reads the major version of semver strings only', () => {
    expect(majorOf('1.0.0')).toBe(1);
    expect(majorOf('12.3.4-beta.1')).toBe(12);
    for (const bad of ['1', '1.0', 'v1.0.0', '', ' 1.0.0', null, 1]) {
      expect(majorOf(bad)).toBeUndefined();
    }
  });

  it('accepts the same major with any minor or patch', () => {
    expect(incompatibility(remote('1.0.0'), '1.0.0')).toBeUndefined();
    expect(incompatibility(remote('1.7.2'), '1.0.0')).toBeUndefined();
    expect(incompatibility(remote('1.0.0'), '1.4.0')).toBeUndefined();
    expect(incompatibility(remote(CONTRACT_VERSION))).toBeUndefined();
  });

  it('refuses another major, a missing version and a missing mount', () => {
    expect(incompatibility(remote('2.0.0'), '1.0.0')).toBe(
      'it implements contract 2.0.0, the host needs 1.x'
    );
    expect(incompatibility(remote('0.9.0'), '1.0.0')).toMatch(/needs 1\.x/);
    expect(incompatibility(remote(undefined))).toBe(
      'it does not state a contract version'
    );
    expect(incompatibility(remote('1.0.0', 'nope'))).toBe(
      'it has no mount function'
    );
    expect(incompatibility(null)).toBe('the module is empty');
    expect(incompatibility('module')).toBe('the module is empty');
  });
});
