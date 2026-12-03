import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Me } from '@/api';
import { readLimit, recordView } from '@/features/history/local-history';
import { routes } from './router';

const auth = vi.hoisted(() => ({
  me: null as Me | null,
  isLoading: false,
}));

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    me: auth.me,
    isLoading: auth.isLoading,
    isError: false,
    setMe: vi.fn(),
    signOut: vi.fn(),
  }),
}));

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  auth.me = null;
  auth.isLoading = false;
  localStorage.clear();
});

afterEach(() => vi.unstubAllGlobals());

describe('真实路由树', () => {
  test('访客能打开本机浏览历史（HIST-001）', async () => {
    recordView({ slug: 'local-demo', title: '本机看过的作品', coverUrl: null });
    renderAt('/me/history');
    expect(await screen.findByRole('heading', { level: 1, name: '浏览历史' })).toBeInTheDocument();
    expect(screen.getByText(/本机记录只保存在这个浏览器/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '本机看过的作品' })).toBeInTheDocument();
  });

  test('访客访问我的作品会回登录并保留 return_to', async () => {
    const router = renderAt('/me/demos');
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toContain('return_to=%2Fme%2Fdemos');
    expect(await screen.findByRole('heading', { name: '登录' })).toBeInTheDocument();
  });

  test('访客访问偏好设置会回登录', async () => {
    const router = renderAt('/me/settings/preferences');
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toContain('return_to=%2Fme%2Fsettings%2Fpreferences');
  });

  test('设置页接入账号偏好，刷新后读取已保存的值，本机条数仅写入浏览器', async () => {
    auth.me = {
      sub: 'prefs-user',
      username: 'alice',
      displayName: 'Alice',
      email: 'alice@example.com',
      role: 'user',
      status: 'active',
      level: 0,
      createdAt: '2026-11-03T00:00:00Z',
      permissions: [],
    };
    const stored = { 'history.record': true, 'collection.public_default': false };
    const fetcher = vi.fn(async (url: string, request?: RequestInit) => {
      if (url !== '/api/v1/me/preferences') throw new Error(`非预期的请求 ${url}`);
      if (request?.method === 'PUT') {
        Object.assign(stored, JSON.parse(String(request.body)));
        return new Response(null, { status: 204 });
      }
      return Response.json(stored);
    });
    vi.stubGlobal('fetch', fetcher);
    renderAt('/me/settings');
    fireEvent.click(await screen.findByRole('link', { name: '偏好设置' }));
    const checkbox = await screen.findByRole('checkbox', { name: '记录账号浏览历史' });
    expect(checkbox).toBeChecked();
    expect(screen.getByText(/已有记录仍会保留/)).toBeInTheDocument();
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('checkbox', { name: '新建自定义收藏夹默认公开' }));
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByText('账号偏好已保存。')).toBeInTheDocument();
    const writes = fetcher.mock.calls.filter(([, request]) => request?.method === 'PUT');
    expect(writes).toHaveLength(1);
    expect(JSON.parse(String(writes[0][1]?.body))).toEqual({
      'history.record': false,
      'collection.public_default': true,
    });

    fireEvent.change(screen.getByRole('combobox', { name: '本机历史保留条数' }), {
      target: { value: '50' },
    });
    expect(readLimit()).toBe(50);
    expect(fetcher.mock.calls.filter(([, request]) => request?.method === 'PUT')).toHaveLength(1);

    cleanup();
    renderAt('/me/settings/preferences');
    expect(await screen.findByRole('checkbox', { name: '记录账号浏览历史' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: '新建自定义收藏夹默认公开' })).toBeChecked();
    expect(screen.getByRole('combobox', { name: '本机历史保留条数' })).toHaveValue('50');
  });

  test('旧地址重定向保留 query 与 hash', async () => {
    const router = renderAt('/my/demos?state=deleted#top');
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toContain(
      'return_to=%2Fme%2Fdemos%3Fstate%3Ddeleted%23top',
    );
  });

  test('404 按清单的 not-found 宽度渲染', async () => {
    renderAt('/no-such-page');
    expect(await screen.findByRole('heading', { name: '404' })).toBeInTheDocument();
    expect(document.querySelector('.max-w-3xl')).toBeInTheDocument();
    expect(document.querySelector('.max-w-4xl')).toBeNull();
  });
});
