import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button, EmptyState, ErrorState, Rating, Skeleton } from '@/components/ui';
import { Page } from '@/components/layout/page';
import {
  archiveDemo,
  deleteDemo,
  deleteDemoRating,
  getDemo,
  postDemoView,
  putDemoRating,
  restoreDemo,
  unarchiveDemo,
  type DemoDetail,
} from '@/api';
import {
  DemoDownload,
  DemoPreview,
  FactRow,
  ModelDeclaration,
  moderationBanner,
  OffsiteBlock,
  PaperThumb,
} from '@/features/demo/detail-sections';
import { DemoTimeline } from '@/features/demo/timeline-section';
import { CollectionControls } from '@/features/collections/collection-controls';
import { AppealBox } from '@/features/appeals/appeal-box';
import { recordView } from '@/features/history/local-history';
import { RelatedSection } from '@/features/demo/related-section';
import styles from './detail-pages.module.css';

export { DemoPreview, DemoDownload } from '@/features/demo/detail-sections';

type Loaded = { kind: 'ok'; demo: DemoDetail } | { kind: 'missing' };

/**
 * 软删之后服务端不再返回标题（`title` 是空串），页面上就只剩一段说明，
 * 作者只能凭 URL 认人。给一个占位，恢复后标题自然回来（issue #372）。
 */
function displayTitle(demo: Pick<DemoDetail, 'title' | 'lifecycleActions'>): string {
  if (demo.title?.trim()) return demo.title;
  return demo.lifecycleActions.restore ? '已删除的作品' : '未命名作品';
}

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('zh-CN');
}

async function fetchDemo(slug: string): Promise<Loaded> {
  const response = await getDemo(slug);
  if (response.status === 200) return { kind: 'ok', demo: response.data };
  if (response.status === 404) return { kind: 'missing' };
  throw new Error(`作品加载失败（HTTP ${response.status}）`);
}

/**
 * 墓碑文案按「这个作品是怎么消失的」分两种。
 *
 * 标准对象 §ST-2 要求 archived 与 removed 的墓碑内容**必须不同**：一个是作者自己下架的，
 * 一个是平台移除的，混成一句「作品不存在」会让作者以为是被删了。
 */
export function tombstoneText(demo: Pick<DemoDetail, 'lifecycleState'> & { updatedAt?: string }): {
  title: string;
  description: string;
} {
  const when = demo.updatedAt ? new Date(demo.updatedAt).toLocaleDateString('zh-CN') : '';
  const suffix = when ? `（${when}）` : '';
  if (demo.lifecycleState === 'archived') {
    return { title: '作者已下架这个作品', description: `作品不再公开展示。${suffix}` };
  }
  if (demo.lifecycleState === 'removed') {
    return {
      title: '这个作品已被移除',
      description: `因违反社区规则，作品已从站内移除。${suffix}`,
    };
  }
  return { title: '这个作品已不可见', description: `它当前不再公开展示。${suffix}` };
}

/** 墓碑判定看**状态**，不看标题是否为空。 */
export function isTombstone(demo: Pick<DemoDetail, 'lifecycleState'>): boolean {
  return demo.lifecycleState === 'archived' || demo.lifecycleState === 'removed';
}

/** 站内还有上一层可以退吗。 */
export function hasInAppHistory(state: unknown): boolean {
  const idx = (state as { idx?: number } | null)?.idx ?? 0;
  return idx > 0;
}

export function DemoDetailPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();

  const goBack = () => {
    if (hasInAppHistory(window.history.state)) {
      navigate(-1);
      return;
    }
    navigate('/demos');
  };

  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['demo', slug],
    queryFn: () => fetchDemo(slug),
    enabled: slug.length > 0,
  });

  useEffect(() => {
    if (!slug) return;
    void postDemoView(slug).catch(() => {
      // 计数失败与用户无关，页面不该因此报错。
    });
  }, [slug]);

  const title = data?.kind === 'ok' ? displayTitle(data.demo) : '作品';

  useEffect(() => {
    if (data?.kind !== 'ok' || isTombstone(data.demo)) return;
    recordView({
      slug: data.demo.slug,
      title: displayTitle(data.demo),
      coverUrl: data.demo.coverUrl ?? null,
    });
  }, [data]);

  const activeDemo = data?.kind === 'ok' && !isTombstone(data.demo) ? data.demo : null;
  const pageEyebrow = activeDemo ? (activeDemo.classifications[0]?.label ?? '作品') : undefined;
  const pageTitle = activeDemo ? <span className={styles.serifTitle}>{title}</span> : title;
  const pageDescription = activeDemo ? (
    <span>
      作者{' '}
      {activeDemo.author.username ? (
        <Link to={'/u/' + activeDemo.author.username} className={styles.textLink}>
          {activeDemo.author.displayName || activeDemo.author.username}
        </Link>
      ) : (
        activeDemo.author.displayName || '（未知作者）'
      )}
      {' · '}
      <span className={styles.mono}>
        {activeDemo.publishedAt
          ? `发布 ${formatDay(activeDemo.publishedAt)}`
          : `创建于 ${formatDay(activeDemo.createdAt)}`}
        {activeDemo.updatedAt !== activeDemo.createdAt &&
          ` · 更新 ${formatDay(activeDemo.updatedAt)}`}
      </span>
    </span>
  ) : undefined;
  const pageActions = activeDemo?.coverUrl ? (
    <PaperThumb coverUrl={activeDemo.coverUrl} />
  ) : undefined;

  const hasLifecycleActions = activeDemo
    ? activeDemo.lifecycleActions.archive ||
      activeDemo.lifecycleActions.unarchive ||
      activeDemo.lifecycleActions.delete ||
      activeDemo.lifecycleActions.restore
    : false;

  return (
    <Page
      title={pageTitle}
      eyebrow={pageEyebrow}
      description={pageDescription}
      actions={pageActions}
    >
      <p className="mb-4 mt-4">
        <Button type="button" inline onClick={goBack}>
          ← 返回上一页
        </Button>
      </p>

      {isPending && <Skeleton lines={4} lineHeight="h-8" />}

      {isError && (
        <ErrorState
          title="作品加载失败"
          description={error instanceof Error ? error.message : undefined}
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      )}

      {data?.kind === 'missing' && (
        <EmptyState title="作品不存在" description="它可能从未公开发布，或者已经被擦除。" />
      )}

      {data?.kind === 'ok' && isTombstone(data.demo) && (
        <>
          <EmptyState {...tombstoneText(data.demo)} />
          {data.demo.lifecycleState === 'removed' ? <AppealBox slug={slug} /> : null}
          <LifecycleBar slug={slug} demo={data.demo} />
        </>
      )}

      {data?.kind === 'ok' && !isTombstone(data.demo) && (
        <article>
          {data.demo.viewCount > 0 || data.demo.downloadCount > 0 ? (
            <p className={'mb-3 mt-0 ' + styles.headStats}>
              浏览 {data.demo.viewCount.toLocaleString('zh-CN')} 次 · 下载{' '}
              {data.demo.downloadCount.toLocaleString('zh-CN')} 次
            </p>
          ) : null}

          <div className={styles.actionBar}>
            <RatingBlock slug={slug} demo={data.demo} />
            <CollectionControls slug={slug} />
            {data.demo.canEdit ? (
              <Link to={`/demos/${encodeURIComponent(slug)}/edit`} className={styles.pillLink}>
                编辑作品
              </Link>
            ) : null}
          </div>

          {data.demo.canEdit && data.demo.moderationState !== 'approved' ? (
            <p
              className={
                'mt-4 ' +
                styles.banner +
                ' ' +
                (data.demo.moderationState === 'pending' ? styles.bannerInfo : styles.bannerDanger)
              }
            >
              {moderationBanner(data.demo.moderationState, data.demo.lifecycleState)}
            </p>
          ) : null}

          {data.demo.lifecycleActions.restore ? (
            <p className={'mt-4 ' + styles.banner + ' ' + styles.bannerWarn}>
              这件作品已删除，恢复期内可以恢复。过了恢复期，就只有你自己能打开这个页面了。
            </p>
          ) : null}

          {/* 外链作品没有本站内容：预览会 302 到作者给的地址，塞进 iframe 大概率被
                对方的 X-Frame-Options 拦成白屏。这里给一个明确的出口，而不是嵌。 */}
          {data.demo.lifecycleState === 'published' ? (
            data.demo.demoType === 'link' ? (
              <OffsiteBlock slug={slug} />
            ) : (
              <DemoPreview slug={slug} />
            )
          ) : null}

          {data.demo.downloadable ? <DemoDownload slug={slug} /> : null}

          {/* 预览舞台通栏放在两栏栅格之上：default 档版心只有 896px，
                预览挤进 1.62fr 的窄栏会被压成 481px 的竖条（复核意见 4）。 */}
          <div className={'mt-6 ' + styles.detailLayout}>
            <div className={styles.detailMain}>
              <section className="space-y-2">
                <h2 className={styles.stageTitle}>简介</h2>
                <p className={'m-0 ' + styles.descText}>
                  {data.demo.description ?? '作者没有填写简介。'}
                </p>
              </section>
            </div>

            <aside className={styles.detailSide}>
              <section className={styles.sheetTabbed}>
                <h2 className={styles.sheetEar}>作品信息</h2>
                <div className={styles.sheetBody}>
                  {data.demo.classifications.length > 0 ? (
                    <FactRow label="分类">
                      <div className="flex flex-wrap gap-1.5">
                        {data.demo.classifications.map((c) => (
                          <Link
                            key={`${c.dimension}:${c.slug}`}
                            to={`/classifications/${c.dimension}/${encodeURIComponent(c.slug)}`}
                            className={styles.chip}
                          >
                            {c.label}
                          </Link>
                        ))}
                      </div>
                    </FactRow>
                  ) : null}

                  <ModelDeclaration models={data.demo.models} />

                  <FactRow label="作品类型">
                    <span className={styles.mono}>{data.demo.demoType}</span>
                  </FactRow>

                  <FactRow label="可下载">{data.demo.downloadable ? '是' : '否'}</FactRow>
                </div>
              </section>

              {hasLifecycleActions ? (
                <section className={styles.sheetTabbed}>
                  <h2 className={styles.sheetEar}>作品管理</h2>
                  <div className={styles.sheetBody}>
                    <LifecycleBar slug={slug} demo={data.demo} />
                  </div>
                </section>
              ) : null}

              {data.demo.isAuthor ? <DemoTimeline slug={slug} /> : null}

              <RelatedSection slug={slug} />
            </aside>
          </div>
        </article>
      )}
    </Page>
  );
}

/** 评分区：平均分 + 票数 + 五颗星。 */
function RatingBlock({ slug, demo }: { slug: string; demo: DemoDetail }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | undefined>();

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['demo', slug] });
  }

  const rate = useMutation({
    mutationFn: async (score: number) => {
      const response =
        score > 0 ? await putDemoRating(slug, { score }) : await deleteDemoRating(slug);
      if (response.status !== 200) {
        throw new Error(
          score > 0 ? `打分失败（HTTP ${response.status}）` : `撤销失败（HTTP ${response.status}）`,
        );
      }
      return response.data;
    },
    onSuccess: () => {
      setError(undefined);
      refresh();
    },
    onError: (err: Error) => setError(err.message),
  });

  const { average, count, mine } = demo.rating;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <Rating
        label="给这个作品打分"
        value={mine ?? 0}
        onChange={(score) => rate.mutate(score)}
        disabled={rate.isPending}
        showValueText
      />
      <span className={'text-xs ' + styles.muted + ' ' + styles.mono}>
        {count > 0 ? `平均 ${average.toFixed(2)} 分，${count} 人评过` : '还没有人评分'}
      </span>
      {error ? (
        <span role="alert" className={styles.fieldError}>
          {error}
        </span>
      ) : null}
    </div>
  );
}

export function LifecycleBar({ slug, demo }: { slug: string; demo: DemoDetail }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const actions = demo.lifecycleActions;

  const run = useMutation({
    mutationFn: async (action: 'archive' | 'unarchive' | 'delete' | 'restore') => {
      const response =
        action === 'archive'
          ? await archiveDemo(slug)
          : action === 'unarchive'
            ? await unarchiveDemo(slug)
            : action === 'delete'
              ? await deleteDemo(slug)
              : await restoreDemo(slug);
      if (response.status !== 200) {
        const message = (response.data as { message?: string } | undefined)?.message;
        throw new Error(message ?? `操作失败（HTTP ${response.status}）`);
      }
      return response;
    },
    onSuccess: async () => {
      setConfirming(false);
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['demo', slug] });
      await queryClient.invalidateQueries({ queryKey: ['demos'] });
    },
    onError: (err: unknown) => {
      setConfirming(false);
      setError(err instanceof Error ? err.message : '操作失败');
    },
  });

  const nothingToDo = !actions.archive && !actions.unarchive && !actions.delete && !actions.restore;
  if (nothingToDo && !error) return null;

  return (
    <section aria-label="作品管理">
      <div className="flex flex-wrap items-center gap-2">
        {actions.archive ? (
          <Button type="button" disabled={run.isPending} onClick={() => run.mutate('archive')}>
            下架作品
          </Button>
        ) : null}
        {actions.unarchive ? (
          <Button type="button" disabled={run.isPending} onClick={() => run.mutate('unarchive')}>
            重新上架
          </Button>
        ) : null}
        {actions.restore ? (
          <Button type="button" disabled={run.isPending} onClick={() => run.mutate('restore')}>
            恢复作品
          </Button>
        ) : null}
        {actions.delete && !confirming ? (
          <Button type="button" danger disabled={run.isPending} onClick={() => setConfirming(true)}>
            删除作品
          </Button>
        ) : null}
      </div>

      {confirming ? (
        <div className={'mt-3 ' + styles.confirmBox}>
          <p className="m-0">
            删除后这件作品对外立刻不可见。删除前设定的恢复期内可以恢复，过期就再也找不回来了。
          </p>
          <div className="mt-2 flex gap-2">
            <Button
              type="button"
              danger
              disabled={run.isPending}
              onClick={() => run.mutate('delete')}
            >
              {run.isPending ? '删除中…' : '确认删除'}
            </Button>
            <Button type="button" disabled={run.isPending} onClick={() => setConfirming(false)}>
              取消
            </Button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className={'mt-2 ' + styles.fieldError}>
          {error}
        </p>
      ) : null}
    </section>
  );
}
