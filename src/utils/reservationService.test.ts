import { describe, expect, it, vi } from 'vitest';
import { ApiError, api } from './api';
import { createReservation, updateReservation } from './reservationService';

vi.mock('react-toastify', () => ({ toast: { error: vi.fn() } }));

const json = (data: unknown) => ({
  data,
  status: 200,
  statusText: '',
  headers: { 'content-type': 'application/json' },
  config: {} as never,
});

describe('reservation writes validate the server answer', () => {
  it('returns the created reservation', async () => {
    const spy = vi
      .spyOn(api, 'post')
      .mockResolvedValueOnce(json({ reservation: { id: 7 } }));
    await expect(createReservation({} as never)).resolves.toEqual({ id: 7 });
    spy.mockRestore();
  });

  it('rejects a create answer without a reservation object', async () => {
    const spy = vi.spyOn(api, 'post').mockResolvedValueOnce(json({}));
    await expect(createReservation({} as never)).rejects.toBeInstanceOf(
      ApiError
    );
    spy.mockRestore();
  });

  it('rejects an update answer that is not an object', async () => {
    const spy = vi
      .spyOn(api, 'patch')
      .mockResolvedValueOnce(json({ reservation: 'ok' }));
    await expect(updateReservation('1', {})).rejects.toBeInstanceOf(ApiError);
    spy.mockRestore();
  });
});
