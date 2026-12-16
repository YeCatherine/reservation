import {
  AxiosError,
  type AxiosAdapter,
  type InternalAxiosRequestConfig,
} from 'axios';
import { describe, expect, it, vi } from 'vitest';
import {
  API_MESSAGES,
  ApiError,
  api,
  expectArray,
  expectCollection,
  expectObject,
  toApiError,
} from './api';

vi.mock('react-toastify', () => ({ toast: { error: vi.fn() } }));

/** Adapter answering every request with a fixed response. */
const answer =
  (status: number, data: unknown, contentType: string): AxiosAdapter =>
  async (config: InternalAxiosRequestConfig) => {
    const response = {
      data,
      status,
      statusText: '',
      headers: { 'content-type': contentType },
      config,
    };
    if (status >= 400) {
      const { AxiosError } = await import('axios');
      throw new AxiosError('fail', 'ERR_BAD_RESPONSE', config, null, response);
    }
    return response;
  };

const offline: AxiosAdapter = async (config) => {
  const { AxiosError } = await import('axios');
  throw new AxiosError('Network Error', 'ERR_NETWORK', config, {});
};

describe('api client', () => {
  it('accepts JSON responses', async () => {
    const res = await api.get('/api/providers', {
      adapter: answer(200, [{ id: 'p' }], 'application/json; charset=utf-8'),
    });
    expect(res.data).toEqual([{ id: 'p' }]);
  });

  it('rejects the HTML a static host returns for /api/* without a backend', async () => {
    const request = api.get('/api/providers', {
      adapter: answer(200, '<!doctype html><div id="root">', 'text/html'),
    });
    await expect(request).rejects.toBeInstanceOf(ApiError);
    await expect(request).rejects.toMatchObject({
      kind: 'unexpected-response',
      message: API_MESSAGES['unexpected-response'],
      status: 200,
    });
  });

  it('reports a network failure (no server) as unreachable', async () => {
    await expect(
      api.get('/api/providers', { adapter: offline })
    ).rejects.toMatchObject({ kind: 'network', message: API_MESSAGES.network });
  });

  it('keeps the status and the server message of JSON errors', async () => {
    const request = api.post(
      '/api/auth/login',
      {},
      {
        adapter: answer(
          401,
          { message: 'Invalid credentials' },
          'application/json'
        ),
      }
    );
    await expect(request).rejects.toMatchObject({
      kind: 'http',
      status: 401,
      message: 'Invalid credentials',
    });
  });

  it('treats an HTML error page as an unexpected response', async () => {
    const request = api.get('/api/x', {
      adapter: answer(502, '<html>Bad gateway</html>', 'text/html'),
    });
    await expect(request).rejects.toMatchObject({
      kind: 'unexpected-response',
      status: 502,
    });
  });

  it('allows 204 No Content without a body', async () => {
    await expect(
      api.delete('/api/x', { adapter: answer(204, '', '') })
    ).resolves.toMatchObject({ status: 204 });
  });

  it('maps a status-0 response (XHR network failure) to network, not http', () => {
    const config = {} as InternalAxiosRequestConfig;
    const zero = {
      data: '',
      status: 0,
      statusText: '',
      headers: {},
      config,
    };
    const error = new AxiosError(
      'Network Error',
      'ERR_NETWORK',
      config,
      {},
      zero
    );
    expect(toApiError(error)).toMatchObject({
      kind: 'network',
      message: API_MESSAGES.network,
    });
  });

  it('toApiError wraps anything unknown as a network error', () => {
    expect(toApiError(new Error('boom'))).toMatchObject({ kind: 'network' });
  });
});

describe('shape checks', () => {
  it('expectArray rejects non-arrays (the old "p.map is not a function")', () => {
    expect(expectArray([1], 'list')).toEqual([1]);
    expect(() => expectArray('<html>', 'providers')).toThrow(ApiError);
    expect(() => expectArray({ length: 1 }, 'providers')).toThrow(
      '(providers)'
    );
  });

  it('expectCollection takes arrays and keyed objects, nothing else', () => {
    expect(expectCollection([{ d: 1 }], 'a')).toEqual([{ d: 1 }]);
    expect(expectCollection({ p1: [] }, 'a')).toEqual({ p1: [] });
    for (const bad of [null, '<html>', 3, undefined])
      expect(() => expectCollection(bad, 'a')).toThrow(ApiError);
  });

  it('expectObject rejects arrays, null and strings', () => {
    expect(expectObject({ a: 1 }, 'x')).toEqual({ a: 1 });
    for (const bad of [null, [], 'text', 3])
      expect(() => expectObject(bad, 'x')).toThrow(ApiError);
  });
});
