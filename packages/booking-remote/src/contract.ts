/**
 * The contract between the host app and the booking remote. The host
 * loads the remote's "./entry" module at runtime and only uses it when
 * its contractVersion has the major version the host was built for;
 * anything else (missing, malformed, other major) makes the host fall
 * back to its built-in booking screen.
 *
 * Changes: add optional props or handle methods -> minor version; remove
 * or change the meaning of anything -> major version (and a new host).
 */
export const CONTRACT_VERSION = '1.0.0';

export interface BookingProps {
  /** Base URL of the Reservation API (packages/api). */
  apiUrl: string;
  colorMode: 'light' | 'dark';
  /** Called when the booking screen fails to render; the host then replaces it. */
  onError?: (error: Error) => void;
}

export interface BookingHandle {
  update(props: BookingProps): void;
  unmount(): void;
}

export interface BookingRemote {
  contractVersion: string;
  /** The remote build's own version (its package.json). */
  remoteVersion: string;
  mount(element: HTMLElement, props: BookingProps): BookingHandle;
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.+-]*)?$/;

/** The major version of a semver string, or undefined when it is not one. */
export function majorOf(version: unknown): number | undefined {
  if (typeof version !== 'string') return undefined;
  const match = SEMVER.exec(version);
  return match ? Number(match[1]) : undefined;
}

/**
 * Why a loaded module cannot be used by a host built for `hostVersion`,
 * or undefined when it can.
 */
export function incompatibility(
  module: unknown,
  hostVersion: string = CONTRACT_VERSION
): string | undefined {
  const remote = module as Partial<BookingRemote> | null;
  if (!remote || typeof remote !== 'object') return 'the module is empty';
  const remoteMajor = majorOf(remote.contractVersion);
  if (remoteMajor === undefined) return 'it does not state a contract version';
  if (remoteMajor !== majorOf(hostVersion)) {
    return `it implements contract ${remote.contractVersion}, the host needs ${majorOf(hostVersion)}.x`;
  }
  if (typeof remote.mount !== 'function') return 'it has no mount function';
  return undefined;
}
