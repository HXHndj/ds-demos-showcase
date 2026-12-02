import { Link } from 'react-router';
import { Page } from '@/components/layout/page';
import shared from './detail-pages.module.css';

export function NotFoundPage() {
  return (
    <Page title="404" description="页面不存在。可能是地址写错了，也可能这个页面已经搬走。">
      <div className={'mt-6 flex flex-col items-center gap-4 ' + shared.notFound}>
        {/* 合着的文件夹：背板带一枚耳签，签上印 NO.404。配色只用 --cream-1 /
            --cream-2 / --pp-line，形状与控件库 EmptyState 的夹子同族。 */}
        <svg
          viewBox="0 0 120 84"
          width="120"
          height="84"
          fill="none"
          aria-hidden="true"
          className="mx-auto"
        >
          <path
            d="M20 18H60Q64 18 64 22V34H98Q102 34 102 38V64Q102 68 98 68H20Q16 68 16 64V22Q16 18 20 18Z"
            fill="var(--cream-2)"
            stroke="var(--pp-line)"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path
            d="M18 42Q18 40 20 40H98Q100 40 100 42V64Q100 66 98 66H20Q18 66 18 64Z"
            fill="var(--cream-1)"
            stroke="var(--pp-line)"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <text className={shared.notFoundCode} x="22" y="31" fontSize="11">
            NO.404
          </text>
        </svg>
        <p className="m-0 text-[13px] text-[var(--ink-3)]">要找的那一页不在这间档案室里。</p>
        <p className="m-0 flex flex-wrap items-center justify-center gap-3">
          <Link to="/demos" className={shared.pillLink}>
            回作品库
          </Link>
          <Link to="/" className={shared.pillLink}>
            回首页
          </Link>
        </p>
      </div>
    </Page>
  );
}
