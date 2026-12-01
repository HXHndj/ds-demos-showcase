import { Link, Outlet } from 'react-router';
import { RouteTitle } from './RouteTitle';

/**
 * 认证壳：登录 / 注册 / 验证邮箱 / 重置密码。
 *
 * 这四页不套主导航：用户还没登录，给他一排可能去不了的入口只会制造
 * 一次无意义的跳转。保留品牌与“回作品库”一条退路。
 */
export function AUTH() {
  return (
    <div className="pp-shell flex min-h-screen flex-col">
      <RouteTitle />
      <header className="pp-topbar-wrap">
        <div className="pp-topbar">
          <div className="pp-topbar__group">
            <div className="pp-pill">
              <Link to="/" className="pp-brand">
                <span className="pp-brand__mark" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M5 5.5h6.5a5.5 5.5 0 0 1 0 11H8.5V19H5z" />
                    <path d="M12.5 9.5h3.2a3.4 3.4 0 0 1 0 6.8h-3.2" />
                  </svg>
                </span>
                <span>DeepDemos 展示</span>
              </Link>
            </div>
          </div>

          <div className="pp-topbar__group">
            <Link className="pp-pill pp-pill--link" to="/demos">
              回作品库
            </Link>
          </div>
        </div>
      </header>
      <main id="main" className="relative z-[1] flex-1">
        <Outlet />
      </main>
      <footer className="pp-site-footer">
        <div className="pp-site-footer__inner">
          <span className="mr-auto text-[var(--ink-4)]">DeepDemos 展示</span>
          <Link to="/community-guidelines">社区规范</Link>
        </div>
      </footer>
    </div>
  );
}
