import { useRef } from 'react';
import { Link } from 'react-router';
import type { DemoSummary } from '@/api';
import { FolderShell } from './folder-shape';

export type DemoCardData = Pick<
  DemoSummary,
  'slug' | 'title' | 'coverUrl' | 'createdAt' | 'matchedIn'
> &
  Partial<Pick<DemoSummary, 'classifications'>>;

/** 磨砂 PP 一体式档案夹作品卡：作品库、首页、探索与搜索共用。 */
export function DemoCard({ demo }: { demo: DemoCardData }) {
  const hostRef = useRef<HTMLAnchorElement>(null);
  const displayTitle = demo.title ?? '（无标题）';
  const classifications = demo.classifications ?? [];
  const primaryTag = classifications[0]?.label ?? '作品';
  const secondaryTags = classifications.slice(1, 3).map((item) => item.label);
  const dateText = new Date(demo.createdAt).toLocaleDateString('zh-CN');
  const metaText = [dateText, ...secondaryTags].join(' · ');

  return (
    <Link ref={hostRef} to={'/demos/' + demo.slug} className="pp-folder-card">
      <div className="pp-folder-card__body">
        <div className="pp-folder-card__shape-wrap">
          <FolderShell
            preset="card"
            tabLabel={primaryTag}
            tabTitle={primaryTag}
            hostRef={hostRef}
            className="pp-folder-card__shape"
          >
            <div className="pp-folder-card__art">
              {demo.coverUrl ? (
                <img src={demo.coverUrl} alt="" decoding="async" />
              ) : (
                <div className="pp-folder-card__placeholder">
                  <svg
                    aria-hidden="true"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z" />
                    <path d="M14 3.5V8.5h5" />
                    <path d="M9 13h6" />
                  </svg>
                  <span className="pp-folder-card__placeholder-code">暂无封面</span>
                </div>
              )}
            </div>

            <div className="pp-folder-card__pocket">
              <h2 className="pp-folder-card__title" title={displayTitle}>
                {displayTitle}
              </h2>
              <p className="pp-folder-card__meta" title={metaText}>
                {metaText}
              </p>
            </div>
          </FolderShell>
        </div>

        {demo.matchedIn === 'description' ? (
          <span className="pp-folder-card__top-meta">简介命中</span>
        ) : null}

        <span className="pp-folder-card__callout" aria-hidden="true">
          <span>查看作品</span>
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M7 17L17 7" />
            <path d="M9 7h8v8" />
          </svg>
        </span>
      </div>
    </Link>
  );
}
