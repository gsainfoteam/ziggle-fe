/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminCampusAccessFrame } from './admin-campus-access-frame';

dayjs.extend(utc);
dayjs.extend(timezone);

const { get, patch, confirm, user } = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
  confirm: vi.fn(),
  user: vi.fn(),
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@/features/auth', () => ({ useUser: user }));
vi.mock('@/common/lib', async () => {
  const { default: createClient } = await import('openapi-react-query');
  const { default: createFetchClient } = await import('openapi-fetch');
  return {
    $api: createClient({ ...createFetchClient(), GET: get, PATCH: patch }),
  };
});
vi.mock('@/common/components', async () => ({
  ...(await import('@/common/components/ui/toggle')),
  Button: ({
    children,
    type,
    onClick,
    disabled,
  }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type={type} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  ),
  Loading: () => null,
  confirmDialog: confirm,
}));

const empty = {
  enabled: false,
  startsAt: null,
  emailIssuedAt: null,
  endsAt: null,
  acceptingNewSessions: false,
  sessionDurationSeconds: 1209600,
  session: null,
};
const active = {
  ...empty,
  enabled: true,
  acceptingNewSessions: true,
  startsAt: '2027-02-13T15:00:00.000Z',
  emailIssuedAt: '2027-02-25T01:30:00.000Z',
  endsAt: '2027-03-04T01:30:00.000Z',
};

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <AdminCampusAccessFrame />
    </QueryClientProvider>,
  );
  return client;
}
const input = (key: string) =>
  screen.getByLabelText('campus.' + key) as HTMLInputElement;
const save = () =>
  screen.getByRole('button', { name: 'campus.save' }) as HTMLButtonElement;
const select = (key: string, value: string) =>
  fireEvent.change(input(key), { target: { value } });

beforeEach(() => {
  vi.resetAllMocks();
  user.mockReturnValue({ data: { isAdmin: true } });
  get.mockResolvedValue({ data: empty, response: new Response() });
});
afterEach(cleanup);

describe('campus access settings', () => {
  it('does not fetch policy for non-admins', () => {
    user.mockReturnValue({ data: { isAdmin: false } });
    renderPage();
    expect(get).not.toHaveBeenCalled();
  });

  it.each(['start', 'email'])(
    'preserves partial year input for %s',
    async (field) => {
      get.mockResolvedValue({ data: active, response: new Response() });
      renderPage();
      await screen.findByRole('switch');

      for (const year of ['0002', '0020', '0202', '2027']) {
        const date = year + '-05-01';
        select(field, date);
        expect(input(field).value).toBe(date);
        if (field === 'email') {
          expect(screen.getByText(year + '-05-08 00:00')).toBeTruthy();
        }
      }
      select(field, '');
      expect(input(field).value).toBe('');
      expect(save().disabled).toBe(true);
      expect(patch).not.toHaveBeenCalled();
    },
  );

  it('rejects incomplete or empty windows and submits just the three fields in KST', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('switch'));
    select('email', '2028-02-25');
    expect(screen.getByText('2028-03-03 00:00')).toBeTruthy();
    expect(save().disabled).toBe(true);
    select('start', '2028-03-03');
    expect(screen.getByRole('alert').textContent).toBe('campus.invalid');
    expect(save().disabled).toBe(true);
    select('start', '2028-02-14');
    expect(patch).not.toHaveBeenCalled();
    patch.mockResolvedValue({ data: active });
    fireEvent.click(save());
    await screen.findByText('campus.success');
    expect(patch).toHaveBeenCalledWith('/auth/campus/policy', {
      body: {
        enabled: true,
        startsAt: '2028-02-14T00:00:00+09:00',
        emailIssuedAt: '2028-02-25T00:00:00+09:00',
      },
    });
    expect(save().disabled).toBe(true);
    expect(screen.getByText(/campus.status.active/)).toBeTruthy();
  });

  it('restores dates on cancel and confirms before stopping without changing saved times', async () => {
    get.mockResolvedValue({ data: active, response: new Response() });
    renderPage();
    const toggle = await screen.findByRole('switch');
    expect(input('start').value).toBe('2027-02-14');
    select('start', '2027-02-16');
    fireEvent.click(screen.getByText('campus.cancel'));
    expect(input('start').value).toBe('2027-02-14');
    select('email', '2027-02-27');
    select('email', '2027-02-25');
    expect(screen.getByText('2027-03-04 10:30')).toBeTruthy();
    fireEvent.click(toggle);
    confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    fireEvent.click(save());
    await waitFor(() => expect(save().disabled).toBe(false));
    expect(patch).not.toHaveBeenCalled();
    patch.mockResolvedValue({
      data: { ...active, enabled: false, acceptingNewSessions: false },
    });
    fireEvent.click(save());
    await screen.findByText(/campus.status.paused/);
    expect(patch).toHaveBeenCalledWith('/auth/campus/policy', {
      body: {
        enabled: false,
        startsAt: active.startsAt,
        emailIssuedAt: active.emailIssuedAt,
      },
    });
  });

  it.each([true, false])(
    'stops a stale confirmation and reloads the policy (background refresh: %s)',
    async (refresh) => {
      get.mockResolvedValue({ data: active, response: new Response() });
      let finish!: (confirmed: boolean) => void;
      confirm.mockReturnValueOnce(
        new Promise<boolean>((resolve) => {
          finish = resolve;
        }),
      );
      const client = renderPage();
      const toggle = (await screen.findByRole('switch')) as HTMLInputElement;
      select('start', '2027-02-16');
      fireEvent.click(toggle);
      fireEvent.click(save());

      const latest = {
        ...active,
        emailIssuedAt: '2027-02-27T01:30:00Z',
        endsAt: '2027-03-06T01:30:00Z',
      };
      get.mockResolvedValue({ data: latest, response: new Response() });
      if (refresh) {
        await act(async () => {
          await client.refetchQueries();
        });
        await waitFor(() => expect(input('email').value).toBe('2027-02-27'));
      }
      await act(async () => finish(true));
      await screen.findByText('campus.changed');
      expect(patch).not.toHaveBeenCalled();
      expect(toggle.checked).toBe(true);
      expect(input('start').value).toBe('2027-02-14');
      expect(input('email').value).toBe('2027-02-27');
      expect(save().disabled).toBe(true);

      confirm.mockResolvedValueOnce(true);
      patch.mockResolvedValue({ data: { ...latest, enabled: false } });
      fireEvent.click(toggle);
      expect(screen.queryByRole('alert')).toBeNull();
      fireEvent.click(save());
      await screen.findByText('campus.success');
      expect(confirm).toHaveBeenCalledTimes(2);
      expect(patch).toHaveBeenCalledTimes(1);
      expect(patch).toHaveBeenCalledWith('/auth/campus/policy', {
        body: {
          enabled: false,
          startsAt: latest.startsAt,
          emailIssuedAt: latest.emailIssuedAt,
        },
      });
    },
  );

  it('keeps edits without saving when the confirmation check fails', async () => {
    get.mockResolvedValueOnce({ data: active, response: new Response() });
    renderPage();
    fireEvent.click(await screen.findByRole('switch'));
    select('start', '2027-02-16');
    confirm.mockResolvedValueOnce(true);
    get.mockRejectedValueOnce(new Error('Network error'));
    fireEvent.click(save());
    await screen.findByText('campus.check_failed');
    expect(patch).not.toHaveBeenCalled();
    expect(input('start').value).toBe('2027-02-16');
    expect(save().disabled).toBe(false);
  });

  it('accepts refreshed dates after reverting while keeping other edits', async () => {
    get.mockResolvedValue({ data: active, response: new Response() });
    const client = renderPage();
    await screen.findByRole('switch');
    select('start', '2027-02-16');
    select('email', '2027-02-26');
    select('email', '2027-02-25');

    get.mockResolvedValue({
      data: {
        ...active,
        emailIssuedAt: '2027-02-27T01:30:00Z',
        endsAt: '2027-03-06T01:30:00Z',
      },
      response: new Response(),
    });
    await act(async () => {
      await client.refetchQueries();
    });
    await waitFor(() => expect(input('email').value).toBe('2027-02-27'));
    expect(input('start').value).toBe('2027-02-16');
    expect(screen.getByText('2027-03-06 10:30')).toBeTruthy();
  });

  it('keeps a failed edit available for retry', async () => {
    get.mockResolvedValue({ data: active, response: new Response() });
    patch.mockResolvedValue({ error: { statusCode: 403 } });
    renderPage();
    await screen.findByRole('switch');
    select('email', '2027-02-26');
    fireEvent.click(save());
    expect((await screen.findByRole('alert')).textContent).toBe(
      'permissions.forbidden',
    );
    expect(input('email').value).toBe('2027-02-26');
    expect(save().disabled).toBe(false);
  });
});
