import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, test } from 'vitest';
import { DemoCard } from './demo-card';

function renderCard(over: Partial<Parameters<typeof DemoCard>[0]['demo']> = {}) {
  return render(
    <MemoryRouter>
      <DemoCard
        demo={{
          slug: 'orbital-study',
          title: '轨道习作',
          coverUrl: null,
          createdAt: '2026-06-01T00:00:00Z',
          matchedIn: 'title',
          classifications: [
            { dimension: 'genre', slug: 'vfx', label: '视觉特效' },
            { dimension: 'technique', slug: 'webgl', label: 'WebGL' },
          ],
          ...over,
        }}
      />
    </MemoryRouter>,
  );
}

describe('DemoCard', () => {
  test('渲染耳签分类、单行标题与完整 title 悬停提示', () => {
    const longTitle =
      '这是一个超过一百三十个字符的超长作品标题测试样本用于验证单行省略号截断与悬停完整题名展示效果_'.repeat(
        3,
      );
    renderCard({ title: longTitle });

    expect(screen.getByText('视觉特效')).toBeInTheDocument();
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveTextContent(longTitle);
    expect(heading).toHaveAttribute('title', longTitle);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/demos/orbital-study');
  });

  test('无封面图时渲染磨砂占位态，有封面图时渲染图片', () => {
    const { rerender } = renderCard({ coverUrl: null });
    expect(screen.getByText('暂无封面')).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <DemoCard
          demo={{
            slug: 'orbital-study',
            title: '轨道习作',
            coverUrl: 'https://example.com/cover.png',
            createdAt: '2026-06-01T00:00:00Z',
            matchedIn: 'description',
          }}
        />
      </MemoryRouter>,
    );
    expect(screen.queryByText('暂无封面')).toBeNull();
    expect(screen.getByText('简介命中')).toBeInTheDocument();
  });
});
