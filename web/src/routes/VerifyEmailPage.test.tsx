import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useSearchParams } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { VerifyEmailPage } from './VerifyEmailPage';

// 验证页守三件事：
// 1) 首次注册验证成功后直接写入登录态并回跳合法站内目标，不再跳登录页；
// 2) 没有新会话（204）或失败/冲突时不假装登录成功；
// 3) 重发成功只说「已受理」，不承诺信真的到了。

const verifyMock = vi.fn();
const resendMock = vi.fn();
const setMeMock = vi.fn();

vi.mock('@/api', () => ({
  postAuthVerifyEmail: (...args: unknown[]) => verifyMock(...args),
  postAuthVerifyEmailResend: (...args: unknown[]) => resendMock(...args),
}));

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    me: null,
    isLoading: false,
    isError: false,
    setMe: setMeMock,
    signOut: vi.fn(),
  }),
}));

function LocationProbe({ label }: { label: string }) {
  const location = useLocation();
  const [params] = useSearchParams();
  return (
    <div data-testid={label}>
      {location.pathname}
      {location.search}
      {params.get('verified') ? ` verified=${params.get('verified')}` : ''}
    </div>
  );
}

function renderPage(initialEntry = '/verify-email?email=a%40b.co') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/login" element={<LocationProbe label="login-probe" />} />
        <Route path="/" element={<LocationProbe label="home-probe" />} />
        <Route path="/submit" element={<LocationProbe label="submit-probe" />} />
        <Route path="/demos" element={<LocationProbe label="demos-probe" />} />
      </Routes>
    </MemoryRouter>,
  );
}

const me = {
  sub: 'u1',
  username: 'alice',
  displayName: 'Alice',
  email: 'a@b.co',
  role: 'user',
  permissions: [],
  status: 'active',
  level: 0,
  createdAt: '2026-12-16T00:00:00Z',
};

function submitCode(code = '123456') {
  fireEvent.change(screen.getByLabelText('验证码'), { target: { value: code } });
  fireEvent.click(screen.getByRole('button', { name: '完成验证' }));
}

beforeEach(() => {
  verifyMock.mockReset();
  resendMock.mockReset();
  setMeMock.mockReset();
});

test('首次验证成功：写入登录态并回到首页，不再经过登录页', async () => {
  verifyMock.mockResolvedValue({ status: 200, data: me });
  renderPage();

  submitCode();

  expect(await screen.findByTestId('home-probe')).toHaveTextContent(/^\/$/);
  expect(verifyMock).toHaveBeenCalledWith({ email: 'a@b.co', code: '123456', autoLogin: true });
  expect(setMeMock).toHaveBeenCalledWith(me);
  expect(screen.queryByTestId('login-probe')).not.toBeInTheDocument();
});

test('验证成功后回到 return_to（含查询参数）', async () => {
  verifyMock.mockResolvedValue({ status: 200, data: me });
  renderPage('/verify-email?email=a%40b.co&return_to=%2Fdemos%3Fq%3Dx%26page%3D2');
  submitCode();

  expect(await screen.findByTestId('demos-probe')).toHaveTextContent('/demos?q=x&page=2');
  expect(setMeMock).toHaveBeenCalledWith(me);
});

test('不合法的 return_to 被丢弃并回到首页', async () => {
  verifyMock.mockResolvedValue({ status: 200, data: me });
  renderPage('/verify-email?email=a%40b.co&return_to=%2F%5Cevil.example%2Fx');
  submitCode();

  expect(await screen.findByTestId('home-probe')).toHaveTextContent(/^\/$/);
});

test('没有新建会话（204）时回登录页并保留 return_to，不写入登录态', async () => {
  verifyMock.mockResolvedValue({ status: 204, data: undefined });
  renderPage('/verify-email?email=a%40b.co&return_to=%2Fsubmit');
  submitCode();

  expect(await screen.findByTestId('login-probe')).toHaveTextContent(
    '/login?verified=1&return_to=%2Fsubmit verified=1',
  );
  expect(setMeMock).not.toHaveBeenCalled();
});

test('验证码不对时留在页面并显示原因，不写入登录态', async () => {
  verifyMock.mockResolvedValue({
    status: 401,
    data: { code: 'unauthorized', message: '验证码不对或已过期' },
  });
  renderPage();
  submitCode('000000');

  expect(await screen.findByRole('alert')).toHaveTextContent('验证码不对或已过期');
  expect(screen.queryByTestId('login-probe')).not.toBeInTheDocument();
  expect(screen.queryByTestId('home-probe')).not.toBeInTheDocument();
  expect(setMeMock).not.toHaveBeenCalled();
});

test('已有其他账号会话（409）时留在页面说明原因，不切换账号', async () => {
  verifyMock.mockResolvedValue({
    status: 409,
    data: { code: 'conflict', message: '当前已登录其他账号，请先退出后再验证' },
  });
  renderPage();
  submitCode();

  expect(await screen.findByRole('alert')).toHaveTextContent('当前已登录其他账号');
  expect(screen.queryByTestId('home-probe')).not.toBeInTheDocument();
  expect(setMeMock).not.toHaveBeenCalled();
});

test('注册时信没发出去，页面上要明说', () => {
  renderPage('/verify-email?email=a%40b.co&sent=0');
  expect(screen.getByRole('status')).toHaveTextContent('验证信没发出去');
});

test('重发只说「已受理」，不承诺信真的到了', async () => {
  resendMock.mockResolvedValue({ status: 204, data: undefined });
  renderPage();

  fireEvent.click(screen.getByRole('button', { name: '重新发送验证码' }));

  const notice = await screen.findByRole('status');
  expect(notice).toHaveTextContent('如果这个邮箱还没验证过');
  // 没有「已发送到你的邮箱」这种承诺：不存在的邮箱也回 204。
  expect(notice).not.toHaveTextContent('已发送到');
});

test('页脚的「去登录」也带着落脚点', () => {
  renderPage('/verify-email?email=a%40b.co&return_to=%2Fsubmit');
  expect(screen.getByRole('link', { name: '去登录' })).toHaveAttribute(
    'href',
    '/login?return_to=%2Fsubmit',
  );
});
