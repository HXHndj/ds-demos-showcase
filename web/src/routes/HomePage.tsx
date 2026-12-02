import { useMemo, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Skeleton } from '@/components/ui';
import {
  listClassifications,
  listDemos,
  type Classification,
  type ClassificationCatalog,
  type DemoList,
  type DemoSummary,
} from '@/api';
import { DemoCard } from '@/features/demo/demo-card';
import { pinPaletteFor, type StackFolderItem } from '@/features/demo/FrostedStackFolder';
import {
  HomeArchiveStage,
  useArchiveStack,
  VISIBLE_STACK_SLOTS,
  type ArchiveEntry,
} from '@/features/demo/HomeArchiveHero';
import { useAuth } from '@/features/auth/AuthContext';
import shared from './public-pages.module.css';
import styles from './HomePage.module.css';

interface IndexColumn {
  dimension: string;
  label: string;
  items: { entry: ArchiveEntry; item: Classification }[];
}

function pickRepresentativeDemo(
  demos: readonly DemoSummary[],
  dimension: string | null,
  slug: string | null,
  fallbackIndex: number,
): DemoSummary | null {
  if (demos.length === 0) return null;
  if (dimension && slug) {
    const matched = demos.filter((d) =>
      (d.classifications ?? []).some((c) => c.dimension === dimension && c.slug === slug),
    );
    const withCover = matched.find((d) => Boolean(d.coverUrl));
    if (withCover) return withCover;
    if (matched[0]) return matched[0];
  }
  const covers = demos.filter((d) => Boolean(d.coverUrl));
  if (covers.length > 0) return covers[fallbackIndex % covers.length];
  return demos[fallbackIndex % demos.length] ?? null;
}

function makeFolderItem(
  id: string,
  code: string,
  label: string,
  dimensionLabel: string,
  count: number,
  demo: DemoSummary | null,
): StackFolderItem {
  const title = demo?.title ?? label;
  const dateText = demo ? new Date(demo.createdAt).toLocaleDateString('zh-CN') : '';
  const demoTags = (demo?.classifications ?? []).map((c) => c.label).filter((t) => t !== label);
  const subtitle = demo
    ? [dimensionLabel, dateText].filter(Boolean).join(' · ')
    : count > 0
      ? `${dimensionLabel} · 共 ${count} 件`
      : dimensionLabel;
  return {
    id,
    code,
    kicker: count > 0 ? `${label} · ${count} 件` : label,
    title,
    subtitle,
    tags: [dimensionLabel, ...demoTags].filter(Boolean).slice(0, 3),
    coverUrl: demo?.coverUrl ?? null,
    pinChar: label.trim().slice(0, 1) || '作',
    pinColors: pinPaletteFor(id),
  };
}

function buildArchiveData(
  demos: readonly DemoSummary[],
  totalDemos: number | undefined,
  catalog: ClassificationCatalog | undefined,
): {
  entries: ArchiveEntry[];
  columns: IndexColumn[];
  shelfEntries: ArchiveEntry[];
  tabEntries: ArchiveEntry[];
} {
  const dimLabels = new Map((catalog?.dimensions ?? []).map((d) => [d.dimension, d.label]));
  const allCount = totalDemos ?? demos.length;
  const allEntry: ArchiveEntry = {
    id: 'all',
    code: 'ARC · 00',
    label: '全部作品',
    dimensionLabel: '全站精选',
    count: allCount,
    href: '/demos',
    folderItem: makeFolderItem(
      'all',
      'ARC · 00',
      '全部作品',
      '全站精选',
      allCount,
      pickRepresentativeDemo(demos, null, null, 0),
    ),
  };

  const activeItems = (catalog?.items ?? [])
    .filter((item) => item.demoCount > 0)
    .slice()
    .sort((a, b) => b.demoCount - a.demoCount || a.label.localeCompare(b.label, 'zh-CN'));

  const categoryEntries: ArchiveEntry[] = activeItems.map((item, idx) => {
    const id = `${item.dimension}:${item.slug}`;
    const dimLabel = dimLabels.get(item.dimension) ?? item.dimension;
    const code = `CAT · ${String(idx + 1).padStart(2, '0')}`;
    const demo = pickRepresentativeDemo(demos, item.dimension, item.slug, idx + 1);
    return {
      id,
      code,
      label: item.label,
      dimensionLabel: dimLabel,
      count: item.demoCount,
      href: `/demos?${item.dimension}=${encodeURIComponent(item.slug)}`,
      folderItem: makeFolderItem(id, code, item.label, dimLabel, item.demoCount, demo),
    };
  });

  const byId = new Map<string, ArchiveEntry>([
    [allEntry.id, allEntry],
    ...categoryEntries.map((e) => [e.id, e] as const),
  ]);

  const columns: IndexColumn[] = (catalog?.dimensions ?? [])
    .map((dim) => ({
      dimension: dim.dimension,
      label: dim.label,
      items: activeItems
        .filter((item) => item.dimension === dim.dimension)
        .slice(0, 6)
        .map((item) => ({ item, entry: byId.get(`${item.dimension}:${item.slug}`)! })),
    }))
    .filter((col) => col.items.length > 0);

  const entries: ArchiveEntry[] = [allEntry, ...categoryEntries];
  for (let padIdx = 1; entries.length < VISIBLE_STACK_SLOTS; padIdx += 1) {
    const padId = `pad-${padIdx}`;
    const code = `ARC · ${String(padIdx).padStart(2, '0')}`;
    entries.push({
      id: padId,
      code,
      label: '精选档案',
      dimensionLabel: '档案层',
      count: allCount,
      href: '/demos',
      folderItem: makeFolderItem(
        padId,
        code,
        '精选档案',
        '档案层',
        allCount,
        pickRepresentativeDemo(demos, null, null, padIdx),
      ),
    });
  }

  return {
    entries,
    columns,
    shelfEntries: categoryEntries.slice(0, 6),
    tabEntries: [allEntry, ...categoryEntries.slice(0, 7)],
  };
}

// 首页：全宽 3D 磨砂 PP 档案叠堆 + 无框编辑式分类索引 + 底部耳签架 + 首屏之下「最新上架」。
// 入口按登录态分叉——未登录给登录，已登录给投稿；拉取 12 条最新作品兼顾分类代表封面与下方三栏展示。
export function HomePage() {
  const { me } = useAuth();
  const navigate = useNavigate();

  const latest = useQuery({
    queryKey: ['home-latest'],
    queryFn: async (): Promise<DemoList> => {
      const response = await listDemos({ sort: 'latest', page: 1, pageSize: 12 });
      if (response.status !== 200) throw new Error('加载失败（' + response.status + '）');
      return response.data;
    },
  });

  // 与作品库 / 分类页同一个目录缓存键：进过作品库再回首页，索引不必重新请求。
  const catalog = useQuery({
    queryKey: ['classifications'],
    queryFn: async (): Promise<ClassificationCatalog> => {
      const response = await listClassifications();
      if (response.status !== 200) throw new Error('分类目录加载失败（' + response.status + '）');
      return response.data;
    },
    staleTime: 5 * 60 * 1000,
  });

  const latestItems = useMemo(() => latest.data?.items ?? [], [latest.data?.items]);
  const totalDemos = latest.data?.total;
  const topThree = latestItems.slice(0, 3);

  const { entries, columns, shelfEntries, tabEntries } = useMemo(
    () => buildArchiveData(latestItems, totalDemos, catalog.isError ? undefined : catalog.data),
    [latestItems, totalDemos, catalog.data, catalog.isError],
  );

  const {
    slots,
    activeId,
    activeEntry,
    captionEntry,
    captionSwitching,
    entryMap,
    selectCategory,
    hoverSelect,
    abandonHover,
  } = useArchiveStack(entries);

  return (
    <div>
      <section className={styles.homeHero} aria-labelledby="home-title">
        <HomeArchiveStage
          entries={entries}
          entryMap={entryMap}
          slots={slots}
          activeEntry={activeEntry}
          captionEntry={captionEntry}
          captionSwitching={captionSwitching}
        />

        <div className={styles.homeIndex}>
          <h1 className={styles.homeTitle} id="home-title">
            <span>DeepDemos 展示</span>
            <em lang="en" aria-hidden="true">
              Selected Demos
            </em>
          </h1>

          <p className="pp-mono-label mt-3.5 mb-0 flex items-center justify-center gap-2 text-[var(--ink-4)] lg:justify-start">
            <span>CURATED INDEX</span>
            {typeof totalDemos === 'number' ? (
              <>
                <span aria-hidden="true">·</span>
                <span>共 {totalDemos} 件作品</span>
              </>
            ) : null}
          </p>

          {catalog.isPending ? (
            <div className="mt-7">
              <Skeleton lines={3} />
            </div>
          ) : null}

          {!catalog.isError && columns.length > 0 ? (
            <>
              <div
                className={styles.indexCols}
                style={{ '--index-cols': Math.min(columns.length, 3) } as CSSProperties}
              >
                {columns.map((column) => (
                  <div key={column.dimension} className="min-w-0">
                    <p className="m-0 mb-2.5 whitespace-nowrap text-xs tracking-[0.04em] text-[var(--ink-4)]">
                      {column.label}
                    </p>
                    <ul className="m-0 list-none p-0" aria-label={column.label}>
                      {column.items.map(({ entry, item }) => (
                        <li key={item.slug}>
                          <Link
                            to={entry.href}
                            className={styles.indexItem}
                            aria-current={activeId === entry.id ? 'true' : undefined}
                            onPointerEnter={() => hoverSelect(entry.id)}
                            onPointerLeave={() => abandonHover(entry.id)}
                            onFocus={() => selectCategory(entry.id)}
                          >
                            <i className={styles.indexDot} aria-hidden="true" />
                            <span className={styles.indexItemName}>{item.label}</span>
                            <span
                              className={styles.indexItemCount}
                              aria-label={`${item.demoCount} 件`}
                            >
                              {String(item.demoCount).padStart(2, '0')}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className={styles.indexTabs} role="group" aria-label="按分类切换档案">
                {tabEntries.map((entry) => (
                  <Button
                    key={entry.id}
                    inline
                    className={'pp-ear ' + styles.indexTab}
                    aria-pressed={activeId === entry.id}
                    onClick={() => selectCategory(entry.id)}
                  >
                    {entry.label}
                  </Button>
                ))}
              </div>
            </>
          ) : null}

          <div className={styles.homeActions}>
            <Link to="/demos" className={styles.homeMorePrimary}>
              浏览作品库 →
            </Link>
            <Link to="/explore" className={styles.homeActionLink}>
              探索
            </Link>
            <Link to="/rankings" className={styles.homeActionLink}>
              排行榜
            </Link>
            <Link to="/models" className={styles.homeActionLink}>
              模型目录
            </Link>
            {me ? (
              <Link to="/submit" className={styles.homeActionAccent}>
                投稿
              </Link>
            ) : (
              <Link to="/login" className={styles.homeActionLink}>
                登录
              </Link>
            )}
          </div>
        </div>

        {!catalog.isError && shelfEntries.length > 0 ? (
          <nav className={styles.homeShelf} aria-label="底部档案耳签">
            {shelfEntries.map((entry, idx) => (
              <Button
                key={entry.id}
                inline
                className={'pp-ear ' + styles.shelfTab}
                aria-current={activeId === entry.id ? 'true' : undefined}
                onPointerEnter={() => hoverSelect(entry.id)}
                onPointerLeave={() => abandonHover(entry.id)}
                onFocus={() => selectCategory(entry.id)}
                onClick={() => navigate(entry.href)}
              >
                <span className="pp-mono-label shrink-0 text-xs tracking-[0.1em] text-[var(--ink-4)]">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 truncate">{entry.label}</span>
              </Button>
            ))}
          </nav>
        ) : null}
      </section>

      <section
        className="relative z-[1] border-t border-[var(--line-1)] bg-[var(--canvas-paper)] py-12"
        aria-labelledby="home-latest-title"
      >
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2
                id="home-latest-title"
                className="pp-serif m-0 text-2xl font-medium tracking-[0.03em] text-[var(--ink-1)]"
              >
                最新上架
              </h2>
              <p className="m-0 mt-1 text-sm text-[var(--ink-3)]">最近发布的作品。</p>
            </div>
            <Link className={shared.textLink} to="/demos?sort=latest">
              查看全部 →
            </Link>
          </div>

          {latest.isPending ? <Skeleton lines={3} /> : null}
          {latest.isError ? (
            <p className="m-0 text-sm text-[var(--ink-3)]">最新作品暂时读不到，先去作品库看看。</p>
          ) : null}
          {latest.data && topThree.length === 0 ? (
            <p className="m-0 text-sm text-[var(--ink-3)]">还没有公开作品。</p>
          ) : null}
          {topThree.length > 0 ? (
            <ul className="m-0 grid list-none grid-cols-1 gap-x-7 gap-y-8 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {topThree.map((demo) => (
                <li key={demo.slug}>
                  <DemoCard demo={demo} />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>
    </div>
  );
}
