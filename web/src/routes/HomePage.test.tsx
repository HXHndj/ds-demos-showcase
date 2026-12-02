import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { listClassifications, listDemos } from '@/api';
import { HomePage } from './HomePage';

vi.mock('@/api', () => ({ listDemos: vi.fn(), listClassifications: vi.fn() }));

const auth = vi.hoisted(() => ({
  me: null as null | { sub: string; username: string; displayName: string },
}));

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    me: auth.me,
    isLoading: false,
    isError: false,
    setMe: vi.fn(),
    signOut: vi.fn(),
  }),
}));

function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(listDemos).mockResolvedValue({
    status: 200,
    data: { items: [], page: 1, pageSize: 3, total: 0 },
  } as never);
  // 默认给一份空目录：绝大多数用例关心的是入口与最新上架，不是索引。
  vi.mocked(listClassifications).mockResolvedValue({
    status: 200,
    data: { dimensions: [], items: [] },
  } as never);
});

describe('HomePage', () => {
  test('未登录：给出作品库、排行榜和登录三个入口', () => {
    auth.me = null;
    renderHome();

    expect(screen.getByRole('link', { name: /浏览作品库/ })).toHaveAttribute('href', '/demos');
    expect(screen.getByRole('link', { name: '排行榜' })).toHaveAttribute('href', '/rankings');
    expect(screen.getByRole('link', { name: '登录' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('link', { name: '投稿' })).toBeNull();
  });

  test('已登录：把登录换成投稿', () => {
    auth.me = { sub: 'u1', username: 'alice', displayName: 'Alice' };
    renderHome();

    expect(screen.getByRole('link', { name: '投稿' })).toHaveAttribute('href', '/submit');
    expect(screen.queryByRole('link', { name: '登录' })).toBeNull();
  });

  test('首页显示最新上架作品', async () => {
    auth.me = null;
    vi.mocked(listDemos).mockResolvedValue({
      status: 200,
      data: {
        items: [
          {
            slug: 'latest-demo',
            title: '最新作品',
            coverUrl: null,
            createdAt: '2026-01-01T00:00:00Z',
            matchedIn: 'title',
          },
        ],
        page: 1,
        pageSize: 3,
        total: 1,
      },
    } as never);
    renderHome();
    expect(await screen.findByRole('link', { name: /最新作品/ })).toHaveAttribute(
      'href',
      '/demos/latest-demo',
    );
  });

  // 首页曾经写着「目前开放的是作品库（只读）」——那是在投稿、评分、审核、排行榜都上线之前的事实。
  // 这条断言钉住「首页不再宣称自己是只读的」。
  test('不再宣称站点是只读的', () => {
    auth.me = null;
    const { container } = renderHome();

    expect(container.textContent).not.toContain('只读');
  });

  test('分类索引把有作品的取值渲染成带编码 slug 的链接', async () => {
    auth.me = null;
    vi.mocked(listClassifications).mockResolvedValue({
      status: 200,
      data: {
        dimensions: [{ dimension: 'genre', label: '形态', mode: 'fixed' }],
        items: [
          { dimension: 'genre', slug: 'game', label: '游戏', demoCount: 13 },
          { dimension: 'genre', slug: '3D建模', label: '3D建模', demoCount: 5 },
          { dimension: 'genre', slug: 'empty', label: '没有作品的取值', demoCount: 0 },
        ],
      },
    } as never);
    renderHome();

    const link = await screen.findByRole('link', { name: /3D建模/ });
    // 中文 slug 必须编码后再进 URL（「3D建模」不是合法的裸 URL 片段）。
    expect(link).toHaveAttribute('href', '/demos?genre=' + encodeURIComponent('3D建模'));
    // demoCount 为 0 的取值不进索引。
    expect(screen.queryByText('没有作品的取值')).toBeNull();
  });

  test('分类目录读失败时索引整块不渲染', async () => {
    auth.me = null;
    vi.mocked(listClassifications).mockRejectedValue(new Error('目录加载失败'));
    renderHome();

    // 加载中的骨架附页也带着「分类索引」题签；失败后连题签一起消失。
    await waitFor(() => expect(screen.queryByText('分类索引')).toBeNull());
  });
});
