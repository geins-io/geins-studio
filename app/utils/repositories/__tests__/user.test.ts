// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { userRepo } from '../user';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockFetch: any = vi.fn();

beforeEach(() => {
  mockFetch.mockReset();
});

describe('userRepo.password', () => {
  const { password } = userRepo(mockFetch);

  // The API mails a link, and only to Geins's own hosts, if it gets a URL.
  it('asks for a code without a callback URL', async () => {
    mockFetch.mockResolvedValue({ requestId: 'r1' });
    const result = await password.beginRestore('a@b.se');
    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toBe('/user/password/restore');
    expect(JSON.parse(JSON.stringify(options.body))).toEqual({
      username: 'a@b.se',
    });
    expect(result).toEqual({ requestId: 'r1' });
  });

  it('completes with a code or with a link token, never both', async () => {
    const data = {
      username: 'a@b.se',
      requestId: 'r1',
      code: 'ABCD2345',
      newPassword: 'Secret123',
    };
    await password.restoreWithCode(data);
    expect(mockFetch).toHaveBeenLastCalledWith('/user/password', {
      method: 'POST',
      body: data,
    });

    await password.restore('token', 'Secret123');
    expect(mockFetch).toHaveBeenLastCalledWith('/user/password', {
      method: 'POST',
      body: { token: 'token', newPassword: 'Secret123' },
    });
  });
});
