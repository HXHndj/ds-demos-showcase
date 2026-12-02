import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, EmptyState, ErrorState, Input, Pagination, Skeleton } from '@/components/ui';
import { Page } from '@/components/layout/page';
import { listModels, type Model } from '@/api';
import styles from './models-benchmarks.module.css';

const PAGE_SIZE = 50;

function matches(model: Model, q: string): boolean {
  if (q === '') return true;
  const needle = q.toLowerCase();
  return (
    model.name.toLowerCase().includes(needle) ||
    model.slug.toLowerCase().includes(needle) ||
    model.vendor.toLowerCase().includes(needle)
  );
}

export function ModelsPage() {
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [draft, setDraft] = useState(q);

  useEffect(() => setDraft(q), [q]);

  const query = useQuery({
    queryKey: ['models', 'active'],
    queryFn: async (): Promise<Model[]> => {
      const response = await listModels({ status: 'active' });
      if (response.status !== 200) throw new Error('模型目录加载失败（' + response.status + '）');
      return response.data.items;
    },
  });

  const filtered = useMemo(
    () => (query.data ?? []).filter((model) => matches(model, q)),
    [query.data, q],
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = new URLSearchParams();
    if (draft.trim() !== '') next.set('q', draft.trim());
    setParams(next);
  }

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(params);
    if (nextPage <= 1) next.delete('page');
    else next.set('page', String(nextPage));
    setParams(next, { replace: true });
  }

  return (
    <Page title="模型目录" description="站内登记的模型档案：厂商、状态与引用它的作品。按名字排序。">
      <form
        className={styles.panel + ' ' + styles.toolbar + ' mt-6'}
        onSubmit={submit}
        role="search"
      >
        <div className="min-w-[16rem] flex-1">
          <Input
            fullWidth
            type="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="模型名、slug 或厂商"
            maxLength={100}
            aria-label="搜索模型"
          />
        </div>
        <Button type="submit" primary>
          搜索
        </Button>
        {q !== '' ? (
          <Button
            type="button"
            onClick={() => {
              setDraft('');
              setParams(new URLSearchParams());
            }}
          >
            清除
          </Button>
        ) : null}
      </form>

      {query.isPending ? (
        <div className="mt-6">
          <Skeleton lines={6} lineHeight="h-12" />
        </div>
      ) : null}

      {query.isError ? (
        <div className="mt-6">
          <ErrorState
            title="模型目录加载失败"
            description={query.error instanceof Error ? query.error.message : '请稍后重试。'}
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
          />
        </div>
      ) : null}

      {query.data && filtered.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={q ? '没有匹配的模型' : '模型目录还是空的'}
            description={q ? '换一个关键词试试。' : '模型目录同步后会出现在这里。'}
          />
        </div>
      ) : null}

      {visible.length > 0 ? (
        <>
          <ul className={styles.modelList + ' m-0 mt-6 list-none p-0'}>
            {visible.map((model) => (
              <li key={model.slug} className={styles.modelRow}>
                <div className="min-w-0">
                  <Link className={styles.modelName} to={'/models/' + model.slug}>
                    {model.name}
                  </Link>
                  <p className={styles.modelMeta + ' m-0 mt-0.5'}>
                    {(model.vendor || '厂商未标注') + ' · ' + model.slug}
                  </p>
                </div>
                <Link
                  className={styles.textLink}
                  to={'/demos?model=' + encodeURIComponent(model.slug)}
                >
                  相关作品
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className={styles.mono + ' ' + styles.muted + ' text-sm'}>
              共 {filtered.length} 个模型
            </span>
            <Pagination
              page={current}
              pageCount={pageCount}
              onPageChange={goToPage}
              disabled={query.isFetching}
            />
          </div>
        </>
      ) : null}
    </Page>
  );
}
