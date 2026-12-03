import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { getMyPreferences, updateMyPreferences, type UserPreferences } from '@/api';
import { Page } from '@/components/layout/page';
import { Button, Checkbox, Select, Skeleton } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthContext';
import { HISTORY_LIMIT_OPTIONS, readLimit, writeLimit } from '@/features/history/local-history';

const historyKey = 'history.record';
const collectionKey = 'collection.public_default';

export function PreferencesPage() {
  const { me } = useAuth();
  return (
    <Page title="偏好设置">
      {me ? <AccountPreferences key={me.sub} account={me.sub} /> : null}
      <LocalHistoryPreference />
    </Page>
  );
}

function AccountPreferences({ account }: { account: string }) {
  const client = useQueryClient();
  const queryKey = ['me', 'preferences', account];
  const [draft, setDraft] = useState<
    Partial<Record<typeof historyKey | typeof collectionKey, boolean>>
  >({});
  const preferences = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const response = await getMyPreferences({ signal });
      if (response.status !== 200) throw new Error(response.data.message);
      const values = response.data;
      if (typeof values[historyKey] !== 'boolean' || typeof values[collectionKey] !== 'boolean') {
        throw new Error('服务端未返回完整的账号偏好');
      }
      return values;
    },
  });
  const save = useMutation({
    mutationFn: async (patch: UserPreferences) => {
      const response = await updateMyPreferences(patch);
      if (response.status !== 204) throw new Error(response.data.message);
    },
    onSuccess: async (_, patch) => {
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData<UserPreferences>(queryKey, (previous) => ({ ...previous, ...patch }));
      setDraft({});
      if (historyKey in patch) void client.invalidateQueries({ queryKey: ['me', 'history'] });
    },
  });

  if (preferences.isPending) return <Skeleton lines={2} />;
  if (preferences.isError) {
    return (
      <div className="mt-4 space-y-2">
        <p role="alert">读取账号偏好失败。{preferences.error.message}</p>
        <Button
          type="button"
          onClick={() => void preferences.refetch()}
          disabled={preferences.isFetching}
        >
          重试
        </Button>
      </div>
    );
  }

  const values = preferences.data;
  const changes = Object.fromEntries(
    Object.entries(draft).filter(([key, value]) => value !== values[key]),
  );
  const change = (key: typeof historyKey | typeof collectionKey, value: boolean) => {
    save.reset();
    setDraft((previous) => ({ ...previous, [key]: value }));
  };

  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!save.isPending && Object.keys(changes).length > 0) save.mutate(changes);
      }}
    >
      <div>
        <Checkbox
          label="记录账号浏览历史"
          checked={draft[historyKey] ?? values[historyKey] === true}
          indeterminate={false}
          disabled={save.isPending}
          onChange={(event) => change(historyKey, event.target.checked)}
        />
        <p className="text-sm">关闭后停止新增账号浏览记录，已有记录仍会保留。</p>
      </div>
      <div>
        <Checkbox
          label="新建自定义收藏夹默认公开"
          checked={draft[collectionKey] ?? values[collectionKey] === true}
          indeterminate={false}
          disabled={save.isPending}
          onChange={(event) => change(collectionKey, event.target.checked)}
        />
        <p className="text-sm">此设置只影响之后新建的自定义收藏夹。</p>
      </div>
      <Button type="submit" primary disabled={save.isPending || Object.keys(changes).length === 0}>
        {save.isPending ? '保存中' : '保存'}
      </Button>
      {save.isError ? <p role="alert">保存失败。{save.error.message}</p> : null}
      {save.isSuccess ? <p role="status">账号偏好已保存。</p> : null}
    </form>
  );
}

function LocalHistoryPreference() {
  const [limit, setLimit] = useState(readLimit);
  const [failed, setFailed] = useState(false);
  return (
    <div className="mt-6 space-y-2">
      <label htmlFor="local-history-limit">本机历史保留条数</label>
      <Select
        id="local-history-limit"
        ariaLabel="本机历史保留条数"
        value={String(limit)}
        options={HISTORY_LIMIT_OPTIONS}
        onChange={(value) => {
          writeLimit(Number(value));
          const stored = readLimit();
          setLimit(stored);
          setFailed(stored !== Number(value));
        }}
      />
      <p className="text-sm">仅在当前浏览器生效，修改后立即保存。下调上限会移除超出的旧记录。</p>
      {failed ? <p role="alert">无法保存本机历史保留条数。</p> : null}
    </div>
  );
}
