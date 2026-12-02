import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

import { listAdminModels, type AdminModelRow, type Model } from '@/api';
import { EmptyState, ErrorState, Pagination, Select, Skeleton } from '@/components/ui';
import {
  isModelDelisted,
  MODEL_STATUSES,
  MODEL_STATUS_LABEL,
  PROFILE_COMPLETENESS_LABEL,
  profileCompleteness,
  type ProfileCompleteness,
} from '@/features/models/profile-completeness';
import wsStyles from '@/routes/workspace-pages.module.css';
import adminStyles from '@/routes/admin-pages.module.css';

export const ADMIN_MODEL_PAGE_SIZE = 20;

export type AdminModelStatusFilter = '' | Model['status'];

/** 标签 → 徽章色调，按「下一步谁来动」定色；两张纯查表，不写字段比较。 */
type BadgeTone = 'success' | 'warn' | 'danger' | 'info' | 'neutral';

const STATUS_TONE: Record<Model['status'], BadgeTone> = {
  active: 'info',
  candidate: 'warn',
  unverified: 'info',
  deprecated: 'neutral',
};

const COMPLETENESS_TONE: Record<ProfileCompleteness, BadgeTone> = {
  complete: 'success',
  partial: 'warn',
  missing: 'warn',
};

const BADGE_CLASS: Record<BadgeTone, string> = {
  success: `${wsStyles.badge} ${wsStyles.badgeSuccess}`,
  warn: `${wsStyles.badge} ${wsStyles.badgeWarn}`,
  danger: `${wsStyles.badge} ${wsStyles.badgeDanger}`,
  info: `${wsStyles.badge} ${wsStyles.badgeInfo}`,
  neutral: `${wsStyles.badge} ${wsStyles.badgeNeutral}`,
};

const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  ...MODEL_STATUSES.map((value) => ({ value, label: MODEL_STATUS_LABEL[value] })),
];

class AdminModelsAccessError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface ModelListProps {
  status: AdminModelStatusFilter;
  page: number;
  onStatusChange: (next: AdminModelStatusFilter) => void;
  onPageChange: (next: number) => void;
}

/**
 * 管理端模型列表（#596）。
 *
 * 列出全部状态的模型，展示名称与 slug、厂商、状态、档案完整度徽章与已下架标记。
 * 筛选与分页状态由父页面写入 URL，本组件只消费 props 与回调。
 */
export function ModelList({ status, page, onStatusChange, onPageChange }: ModelListProps) {
  const query = useQuery({
    queryKey: ['admin', 'models', 'list', status],
    queryFn: async (): Promise<AdminModelRow[]> => {
      const res = await listAdminModels(status === '' ? undefined : { status });
      if (res.status === 200) return res.data.items;
      if (res.status === 401) throw new AdminModelsAccessError(401, '请先登录');
      if (res.status === 403) throw new AdminModelsAccessError(403, '没有模型管理权限');
      throw new Error('模型列表加载失败（HTTP ' + res.status + '）');
    },
    retry: false,
  });

  const items = query.data ?? [];
  const pageCount = Math.max(1, Math.ceil(items.length / ADMIN_MODEL_PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pageCount);
  const visible = items.slice(
    (current - 1) * ADMIN_MODEL_PAGE_SIZE,
    current * ADMIN_MODEL_PAGE_SIZE,
  );

  const accessError = query.error instanceof AdminModelsAccessError ? query.error : null;
  const showPending = query.isPending;
  const showAccessError = !showPending && query.isError && accessError !== null;
  const showGenericError = !showPending && query.isError && accessError === null;
  const showEmpty =
    !showPending && !query.isError && query.data !== undefined && items.length === 0;
  const showList = !showPending && !query.isError && visible.length > 0;

  return (
    <section className={wsStyles.panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-[var(--ink-1)]">模型列表</h2>
          <p className="mt-0.5 text-xs text-[var(--ink-4)]">
            全部状态的站内模型，含厂商、状态、档案完整度与已下架标记。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="admin-model-status" className="text-sm text-[var(--ink-2)]">
            状态
          </label>
          <Select
            id="admin-model-status"
            value={status}
            options={STATUS_OPTIONS}
            onChange={(value) => onStatusChange(value as AdminModelStatusFilter)}
          />
        </div>
      </div>

      {showPending ? (
        <div className="mt-4">
          <Skeleton lines={5} />
        </div>
      ) : null}

      {showAccessError ? (
        <div className="mt-4">
          <EmptyState
            title={accessError.status === 401 ? '请先登录' : '没有查看权限'}
            description={
              accessError.status === 401
                ? '模型列表是管理端功能，需要先登录。'
                : '当前账号缺少模型管理权限，无法读取管理端模型列表。'
            }
          />
        </div>
      ) : null}

      {showGenericError ? (
        <div className="mt-4">
          <ErrorState
            title="模型列表加载失败"
            description={query.error instanceof Error ? query.error.message : '请稍后重试。'}
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
          />
        </div>
      ) : null}

      {showEmpty ? (
        <div className="mt-4">
          <EmptyState
            title="暂无模型"
            description={
              status === ''
                ? '还没有登记任何模型，可从上方导入或下方手动新建。'
                : '当前状态下没有模型。'
            }
          />
        </div>
      ) : null}

      {showList ? (
        <>
          {/* 负外边距把行列表贴到面板边：行内 16px 内距与面板留白对齐，保持队列密度。 */}
          <ul className={`${wsStyles.rowList} mt-4 -mx-4`}>
            {visible.map(({ model, specs }) => {
              const completeness = profileCompleteness(specs);
              const delisted = isModelDelisted(model);
              return (
                <li key={model.slug} className={`${wsStyles.row} flex-wrap justify-between`}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        className={`${wsStyles.rowTitle} hover:underline`}
                        to={'/models/' + model.slug}
                      >
                        {model.name}
                      </Link>
                      <span className={`${wsStyles.mono} ${wsStyles.muted}`}>{model.slug}</span>
                    </div>
                    <p className={`${adminStyles.modelRowMeta} mt-0.5`}>
                      {model.vendor || '厂商未标注'}
                      {model.status === 'deprecated' && model.mergedIntoSlug ? (
                        <>
                          {' · 已合并到 '}
                          <Link className="underline" to={'/models/' + model.mergedIntoSlug}>
                            {model.mergedIntoSlug}
                          </Link>
                        </>
                      ) : null}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      data-tone={STATUS_TONE[model.status]}
                      className={BADGE_CLASS[STATUS_TONE[model.status]]}
                    >
                      {MODEL_STATUS_LABEL[model.status]}
                    </span>
                    <span
                      data-tone={COMPLETENESS_TONE[completeness]}
                      className={BADGE_CLASS[COMPLETENESS_TONE[completeness]]}
                    >
                      {PROFILE_COMPLETENESS_LABEL[completeness]}
                    </span>
                    {delisted ? (
                      <span
                        data-tone="neutral"
                        className={`${wsStyles.badge} ${wsStyles.badgeNeutral}`}
                      >
                        已下架
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs text-[var(--ink-4)]">共 {items.length} 个模型</span>
            <Pagination
              page={current}
              pageCount={pageCount}
              onPageChange={onPageChange}
              disabled={query.isFetching}
            />
          </div>
        </>
      ) : null}
    </section>
  );
}
