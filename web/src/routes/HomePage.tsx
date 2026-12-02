import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Page, PageSection } from '@/components/layout/page';
import { Skeleton } from '@/components/ui';
import { listClassifications, listDemos, type ClassificationCatalog, type DemoList } from '@/api';
import { DemoCard } from '@/features/demo/demo-card';
import { useAuth } from '@/features/auth/AuthContext';
import shared from './public-pages.module.css';
import styles from './HomePage.module.css';

// 首页只做一件事：把「这站是什么」和「现在能去哪」说清楚。
// 入口按登录态分叉——未登录给登录，已登录给投稿；两者都给的首页会把人劝走。
export function HomePage() {
  const { me } = useAuth();
  const latest = useQuery({
    queryKey: ['home-latest'],
    queryFn: async (): Promise<DemoList> => {
      const response = await listDemos({ sort: 'latest', page: 1, pageSize: 3 });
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

  return (
    <Page
      title={
        <>
          <span className={shared.displayTitle}>DeepDemos</span>{' '}
          <span className={shared.serifTitle}>展示</span>
        </>
      }
      description="这里托管可运行的作品：网页作品或压缩包，审核通过后公开。可以按形态、技术、模型筛选作品库，看排行榜；登录后能投稿和评分。"
    >
      {/* 包一层让首个附页成为父容器的首个元素，:first-child 归零才生效 */}
      <div>
        {/* 入口整行放页身自己换行：页头 actions 槽是 shrink-0，sm 起横排会把
            标题列挤到断词（5 枚胶囊 ≈430px，640px 视口下 h1 只剩一百来px）。 */}
        <p className="mt-6 flex flex-wrap gap-3">
          <Link to="/demos" className={shared.pillLink}>
            浏览作品库 →
          </Link>
          <Link to="/explore" className={shared.pillLink}>
            探索
          </Link>
          <Link to="/rankings" className={shared.pillLink}>
            排行榜
          </Link>
          <Link to="/models" className={shared.pillLink}>
            模型目录
          </Link>
          {me ? (
            <Link to="/submit" className={shared.pillLink + ' ' + shared.pillLinkPrimary}>
              投稿
            </Link>
          ) : (
            <Link to="/login" className={shared.pillLink}>
              登录
            </Link>
          )}
        </p>

        {catalog.isPending ? (
          <section className={shared.sheetTabbed}>
            <h2 className={shared.sheetEar}>分类索引</h2>
            <div className={shared.sheetBody}>
              <Skeleton lines={3} />
            </div>
          </section>
        ) : null}

        {catalog.data ? <ClassIndex catalog={catalog.data} /> : null}

        <PageSection
          title="最新上架"
          description="最近发布的作品。"
          actions={
            <Link className={shared.textLink} to="/demos?sort=latest">
              查看全部
            </Link>
          }
        >
          {latest.isPending ? <Skeleton lines={3} /> : null}
          {latest.isError ? (
            <p className="m-0 text-sm text-[var(--ink-3)]">最新作品暂时读不到，先去作品库看看。</p>
          ) : null}
          {latest.data && latest.data.items.length === 0 ? (
            <p className="m-0 text-sm text-[var(--ink-3)]">还没有公开作品。</p>
          ) : null}
          {latest.data && latest.data.items.length > 0 ? (
            <ul className="m-0 grid list-none grid-cols-1 gap-x-4 gap-y-7 p-0 sm:grid-cols-2 sm:gap-x-6 lg:grid-cols-3 lg:gap-x-6 lg:gap-y-8">
              {latest.data.items.map((demo) => (
                <li key={demo.slug}>
                  <DemoCard demo={demo} />
                </li>
              ))}
            </ul>
          ) : null}
        </PageSection>
      </div>
    </Page>
  );
}

/** 「分类索引」附页：按维度分栏，每栏只列有作品的取值（demoCount 降序，前 6 行）。 */
function ClassIndex({ catalog }: { catalog: ClassificationCatalog }) {
  const columns = catalog.dimensions
    .map((dimension) => ({
      dimension,
      values: catalog.items
        .filter((item) => item.dimension === dimension.dimension && item.demoCount > 0)
        .sort((a, b) => b.demoCount - a.demoCount)
        .slice(0, 6),
    }))
    .filter((column) => column.values.length > 0);

  // 目录读到但没有任何有作品的取值：整块不渲染，不留一只空附页。
  if (columns.length === 0) return null;

  return (
    <section className={shared.sheetTabbed}>
      <h2 className={shared.sheetEar}>分类索引</h2>
      <div className={shared.sheetBody}>
        <div className={styles.indexCols}>
          {columns.map(({ dimension, values }) => (
            <div key={dimension.dimension} className="flex flex-col gap-2">
              <p className={'pp-mono-label m-0 ' + styles.indexColLabel}>{dimension.label}</p>
              <div className="flex flex-col">
                {values.map((item) => (
                  <Link
                    key={item.slug}
                    to={'/demos?' + dimension.dimension + '=' + encodeURIComponent(item.slug)}
                    className={styles.indexRow}
                  >
                    <span className={styles.indexName}>{item.label}</span>
                    <span className={styles.indexCount}>{item.demoCount}</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
