/**
 * What a person reads when sign-in or sign-up fails, from the API's
 * answer. Shared by the web and native apps so both say the same thing.
 */
export type SignInMode = 'sign-in' | 'register';

export const SERVICE_UNREACHABLE =
  'The booking service cannot be reached. Check your connection and try again.';

/**
 * @param status HTTP status, or undefined when no answer arrived.
 * @param retryAfter the Retry-After header of a 429, in seconds.
 */
export function signInError(
  mode: SignInMode,
  status: number | undefined,
  retryAfter: string | null
): string {
  if (status === undefined) return SERVICE_UNREACHABLE;
  if (status === 429) {
    const minutes = Math.max(1, Math.ceil(Number(retryAfter ?? 60) / 60));
    return `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
  }
  if (mode === 'sign-in' && status === 401) return 'Wrong handle or password.';
  if (mode === 'register' && status === 409)
    return 'That handle is taken. Choose another one.';
  if (status === 400)
    return mode === 'register'
      ? 'Check the fields: handle 3–32 lowercase letters, digits, - or _; password at least 12 characters.'
      : 'Enter your handle and password.';
  return 'Something went wrong. Try again.';
}
