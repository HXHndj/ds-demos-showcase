import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { listRelatedDemos } from '@/api';
import styles from '@/routes/detail-pages.module.css';

/**
 * 相关作品（内容信号：共用分类 / 共用模型 / 同一作者）。
 *
 * 三个刻意的选择：
 * - **读不到或为空就整块不渲染**。
 * - **不显示「因为共用 3D建模」**。
 * - **不按流量排**。
 */
export function RelatedSection({ slug }: { slug: string }) {
  const query = useQuery({
    queryKey: ['related', slug],
    queryFn: async () => {
      const response = await listRelatedDemos(slug);
      if (response.status !== 200) throw new Error(`相关作品加载失败（HTTP ${response.status}）`);
      return response.data;
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const items = query.data?.items ?? [];
  if (query.isError || items.length === 0) return null;

  return (
    <section className="pp-filed" aria-labelledby="related-heading">
      <h2 id="related-heading" className="pp-filed__ear pp-ear pp-ear--start">
        相关作品
      </h2>
      <div className="pp-filed__body">
        <ul className={'m-0 ' + styles.relatedList}>
          {items.map((item) => (
            <li key={item.slug}>
              <Link to={`/demos/${item.slug}`} className={styles.relatedItem}>
                {item.coverUrl ? (
                  <span className={styles.thumbSm}>
                    <img src={item.coverUrl} alt="" />
                  </span>
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className={'block truncate ' + styles.relatedTitle}>
                    {item.title ?? item.slug}
                  </span>
                  {item.classifications?.length ? (
                    <span className={'mt-0.5 block truncate ' + styles.relatedMeta}>
                      {item.classifications.map((c) => c.label).join(' · ')}
                    </span>
                  ) : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
