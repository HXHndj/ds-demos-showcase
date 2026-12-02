import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { listRecommendations } from '@/api';
import shared from '@/routes/public-pages.module.css';

/**
 * 「为你推荐」条。
 *
 * 只在登录后才可能有内容，而「未登录」与「还没有推荐」在界面上是同一种处置：
 * 整块不渲染。区别在接口上（401 vs 空数组），不在界面上——给访客看一句
 * 「登录后为你推荐」既占地方又泄了「我们知道你是谁」的错觉。
 *
 * 放在列表页顶部而不是详情页：详情页已经有「相关作品」，那是「这件作品旁边有什么」，
 * 这里是「你可能会想看的」，两件事，别塞进同一个区块。
 */
export function RecommendationStrip() {
  const query = useQuery({
    queryKey: ['recommendations'],
    queryFn: async () => {
      const res = await listRecommendations({ limit: 6 });
      if (res.status !== 200) throw new Error(`推荐加载失败（HTTP ${res.status}）`);
      return res.data.items;
    },
    // 现算的改动频次很低：浏览一件作品就可能改一次排序，但那不值得每次进列表页都重算。
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const items = query.data ?? [];
  if (query.isError || items.length === 0) return null;

  return (
    <section className={shared.rec} aria-labelledby="recommendation-heading">
      <div className={shared.recHead}>
        <h2 id="recommendation-heading" className={shared.recTitle}>
          为你推荐
        </h2>
      </div>
      <ul className={shared.recList}>
        {items.map((item) => (
          <li key={item.slug}>
            <Link to={`/demos/${item.slug}`} className={shared.recCard}>
              {item.coverUrl ? (
                <span className={shared.thumbSm}>
                  <img src={item.coverUrl} alt="" decoding="async" />
                </span>
              ) : null}
              <span className={shared.recBody}>
                <span className={shared.recName}>{item.title}</span>
                {item.classifications.length > 0 ? (
                  <span className={shared.recMeta}>
                    {item.classifications.map((c) => c.label).join(' · ')}
                  </span>
                ) : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
