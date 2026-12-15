import { readFileSync } from 'node:fs';

import { test } from '@e2e-dev/web';
import { expect } from 'e2e';

/**
 * 首次注册并完成邮箱验证后自动登录、回跳和失败路径（#815）。
 *
 * 与 closed-loop / lifecycle 的区别：这里专门钉「注册 → 验证」这一段本身，
 * 包括带查询参数的原页面回跳、刷新后会话仍在、验证码错误不建会话，以及
 * 已有其他账号会话时不静默切换账号。
 *
 * 前置条件同 closed-loop：服务已起好、灌过开发种子，API 开了
 * `MAIL_LOG_CODES=1` 且 `E2E_API_LOG` 指向其日志文件。
 */

type Screen = import('e2e').Screen;
type App = import('e2e').App;

function readVerificationCode(email: string): string {
  const path = process.env.E2E_API_LOG;
  if (!path) {
    throw new Error('E2E_API_LOG 未设置：注册要靠它从 API 日志里取验证码。');
  }
  const lines = readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.includes(`"${email}"`) && line.includes('验证码是'));
  if (lines.length === 0) {
    throw new Error(`日志里找不到发给 ${email} 的验证码（日志：${path}）`);
  }
  const match = /验证码是 (\d{6})/.exec(lines[lines.length - 1]);
  if (!match) throw new Error(`日志行里没有 6 位码：${lines[lines.length - 1]}`);
  return match[1];
}

// 用户名字段上限 20 字符（3–20、只允许字母数字下划线连字符），所以 runId 必须短。
function uniqueRunId(): string {
  return `${Date.now().toString(36).slice(-6)}${Math.random().toString(36).slice(2, 5)}`;
}

async function registerAndOpenVerify(
  app: App,
  screen: Screen,
  email: string,
  username: string,
  returnTo?: string,
): Promise<void> {
  const query = returnTo === undefined ? '' : `?return_to=${encodeURIComponent(returnTo)}`;
  await app.open(`/register${query}`);
  await screen.getByLabel('邮箱').fill(email);
  await screen.getByLabel('用户名').fill(username);
  await screen.getByLabel(/密码/).fill('e2e-author-password');
  await screen.getByRole('button', { name: '注册' }).click();
  await expect(screen.getByRole('heading', { name: '验证邮箱' })).toBeVisible();
}

async function submitCode(screen: Screen, code: string): Promise<void> {
  await screen.getByLabel('验证码').fill(code);
  await screen.getByRole('button', { name: '完成验证' }).click();
}

test('首次注册验证后自动登录，保留带查询参数的回跳，刷新后仍可访问个人页面', async ({
  app,
  screen,
  browser,
}) => {
  const runId = uniqueRunId();
  const email = `e2e-${runId}@example.com`;
  const username = `e2e-${runId}`;

  // 从作品库拿一条真实作品详情路径，模拟「从作品详情页发起注册」。
  await app.open('/demos');
  const card = screen.getByRole('link', { name: /NO\.\d+/ }).first();
  await expect(card).toBeVisible();
  const href = await card.getAttribute('href');
  if (!href) throw new Error('作品卡片没有 href');
  const target = `${href.split('?')[0]}?from=verify-email-e2e`;

  await registerAndOpenVerify(app, screen, email, username, target);
  await submitCode(screen, readVerificationCode(email));

  await expect(screen.getByTestId('user-menu-trigger')).toBeVisible();
  await expect(screen.getByRole('heading', { level: 1 })).toBeVisible();
  await expect
    .poll(
      async () => {
        const url = new URL(await browser.url());
        return url.pathname + url.search;
      },
      { timeout: 15_000 },
    )
    .toBe(target);

  // 刷新后会话仍在：页头还是登录态，/me 返回同一个邮箱。
  await browser.reload();
  await expect(screen.getByTestId('user-menu-trigger')).toBeVisible();
  const me = await browser.evaluate(async () => {
    const response = await fetch('/api/v1/me');
    if (!response.ok) return { status: response.status, email: '' };
    const body = (await response.json()) as { email?: string };
    return { status: response.status, email: body.email ?? '' };
  });
  expect(me.status).toBe(200);
  expect(me.email).toBe(email);

  // 个人页面可访问，刷新后仍能访问。
  await app.open('/me/notifications');
  await expect(screen.getByRole('heading', { name: '通知' })).toBeVisible();
  await expect(screen.getByTestId('user-menu-trigger')).toBeVisible();
  await browser.reload();
  await expect(screen.getByRole('heading', { name: '通知' })).toBeVisible();
  await expect(screen.getByTestId('user-menu-trigger')).toBeVisible();
});

test('验证码错误不建立会话，改填正确验证码后才自动登录', async ({ app, screen, browser }) => {
  const runId = uniqueRunId();
  const email = `e2e-${runId}@example.com`;
  const username = `e2e-${runId}`;

  await registerAndOpenVerify(app, screen, email, username);
  await submitCode(screen, '000000');

  await expect(screen.getByRole('alert')).toContainText('验证码不对或已过期');
  await expect(screen.getByRole('heading', { name: '验证邮箱' })).toBeVisible();
  await expect(screen.getByTestId('user-menu-trigger')).not.toBeVisible();
  const cookies = await browser.cookies();
  expect(cookies.some((cookie) => cookie.name === '__Host-demo_session')).toBe(false);

  await submitCode(screen, readVerificationCode(email));
  await expect(screen.getByTestId('user-menu-trigger')).toBeVisible();
  await expect(screen.getByRole('heading', { name: 'DeepDemos 展示' })).toBeVisible();
});

test('已有其他账号会话时拒绝自动登录，退出原账号后同一验证码可继续', async ({ app, screen }) => {
  const runId = uniqueRunId();
  const emailA = `e2e-${runId}-a@example.com`;
  const emailB = `e2e-${runId}-b@example.com`;

  await registerAndOpenVerify(app, screen, emailA, `e2e-${runId}a`);
  await submitCode(screen, readVerificationCode(emailA));
  await expect(screen.getByTestId('user-menu-trigger')).toBeVisible();

  // 已登录 A 的浏览器里再注册 B，验证 B 时不得静默切换账号。
  const target = '/submit';
  await registerAndOpenVerify(app, screen, emailB, `e2e-${runId}b`, target);
  const codeB = readVerificationCode(emailB);
  await submitCode(screen, codeB);

  await expect(screen.getByRole('alert')).toContainText('当前已登录其他账号');
  await expect(screen.getByRole('heading', { name: '验证邮箱' })).toBeVisible();

  // 认证页不渲染用户菜单，回首页确认原账号 A 的会话仍在，再从页头退出。
  await app.open('/');
  await expect(screen.getByTestId('user-menu-trigger')).toBeVisible();
  await screen.getByTestId('user-menu-trigger').click();
  await screen.getByRole('menuitem', { name: '登出' }).click();
  await expect(screen.getByTestId('user-menu-trigger')).not.toBeVisible();

  // 退出 A 后重新打开验证页，用同一个未消费的验证码完成 B 的自动登录并回跳。
  await app.open(
    `/verify-email?email=${encodeURIComponent(emailB)}&return_to=${encodeURIComponent(target)}`,
  );
  await submitCode(screen, codeB);

  await expect(screen.getByTestId('user-menu-trigger')).toBeVisible();
  await expect(screen.getByRole('heading', { name: '投稿' })).toBeVisible();
});
