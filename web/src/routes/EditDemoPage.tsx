import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { Button, ErrorState, FileInput, Input, Select, Skeleton, Textarea } from '@/components/ui';
import { Page } from '@/components/layout/page';
import { ClassificationPicker } from '@/components/classification-picker';
import { ModelPicker } from '@/components/model-picker';
import { getDemo, updateDemo, type DemoDetail, type Error as ApiError } from '@/api';
import { useAuth } from '@/features/auth/AuthContext';
import { RevisionHistory } from '@/features/demo/revision-history';
import shared from './detail-pages.module.css';

const MAX_PACKAGE_BYTES = 200 * 1024 * 1024;

const DEMO_TYPES = [
  { value: 'web', label: '网页作品（单个 HTML/SVG，或一个含 index.html 的 zip）' },
  { value: 'zip', label: '压缩包作品（zip）' },
];

function acceptFor(demoType: string): string {
  return demoType === 'zip'
    ? '.zip,application/zip'
    : '.zip,.html,.htm,.svg,text/html,image/svg+xml';
}

type Loaded = { kind: 'ok'; demo: DemoDetail } | { kind: 'missing' };

async function load(slug: string): Promise<Loaded> {
  const response = await getDemo(slug);
  if (response.status === 200) {
    return { kind: 'ok', demo: response.data };
  }
  if (response.status === 404) return { kind: 'missing' };
  throw new Error(`读取作品失败：HTTP ${response.status}`);
}

export function EditDemoPage() {
  const { slug = '' } = useParams();
  const { me, isLoading: authLoading } = useAuth();

  const [state, setState] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [demoType, setDemoType] = useState('web');
  const [modelSlugs, setModelSlugs] = useState<string[]>([]);
  const [classificationSlugs, setClassificationSlugs] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ revisionNo: number } | null>(null);

  useEffect(() => {
    if (authLoading || !me || slug === '') return;
    let cancelled = false;
    void (async () => {
      try {
        const next = await load(slug);
        if (cancelled) return;
        setState(next);
        if (next.kind === 'ok') {
          setTitle(next.demo.title ?? '');
          setDescription(next.demo.description ?? '');
          setDemoType(next.demo.demoType === '' ? 'web' : next.demo.demoType);
          setModelSlugs(next.demo.models.map((m) => m.slug));
          setClassificationSlugs(next.demo.classifications.map((c) => c.slug));
        }
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : '读取作品失败');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, me, slug]);

  if (!authLoading && !me) {
    return <Navigate to={`/login?return_to=/demos/${encodeURIComponent(slug)}/edit`} replace />;
  }

  if (loadError) {
    return (
      <Page title="编辑作品">
        <ErrorState
          title="读取作品失败"
          description={loadError}
          onRetry={() => window.location.reload()}
        />
      </Page>
    );
  }

  if (!state) {
    return (
      <Page title="编辑作品">
        <Skeleton lines={4} lineHeight="h-8" />
      </Page>
    );
  }

  if (state.kind === 'missing') {
    return (
      <Page title="作品不存在" description="可能链接有误，或者它已经被删除了。">
        <p className="mt-6">
          <Link className={shared.pillLink} to="/demos">
            回作品库
          </Link>
        </p>
      </Page>
    );
  }

  if (state.kind === 'ok' && !state.demo.canEdit) {
    return (
      <Page
        title="不能编辑这条作品"
        description="只有作者本人能编辑。如果你确实需要修改，请联系站点管理员。"
      >
        <p className="mt-6">
          <Link to={`/demos/${encodeURIComponent(slug)}`} className={shared.pillLink}>
            回到作品页
          </Link>
        </p>
      </Page>
    );
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await updateDemo(slug, {
        title,
        description: description === '' ? undefined : description,
        demoType: file ? demoType : undefined,
        modelSlugs: modelSlugs,
        ...(classificationSlugs.length > 0 ? { classificationSlugs: classificationSlugs } : {}),
        package: file ?? undefined,
      });
      if (response.status === 200) {
        setDone({ revisionNo: response.data.revisionNo });
        return;
      }
      const body = response.data as ApiError;
      setError(body.message);
    } catch {
      setError('保存失败，请检查网络后重试');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Page
        title="已提交新版"
        description={
          '第 ' +
          done.revisionNo +
          ' 版已提交，正在等复审。复审期间线上仍然是上一个通过审核的版本，读者看到的内容不会因为你在改稿而中断。'
        }
      >
        <div className={'mt-6 ' + shared.receipt}>
          <svg
            width="88"
            height="68"
            viewBox="0 0 88 68"
            fill="none"
            aria-hidden="true"
            className="mx-auto mb-4"
          >
            <path
              d="M8 14C8 10.6863 10.6863 8 14 8H33C35.2091 8 37.245 9.18868 38.3324 11.1112L41 16H74C77.3137 16 80 18.6863 80 22V54C80 57.3137 77.3137 60 74 60H14C10.6863 60 8 57.3137 8 54V14Z"
              fill="var(--cream-1)"
              stroke="var(--pp-line)"
              strokeWidth="1.5"
            />
            <rect
              x="14"
              y="24"
              width="60"
              height="30"
              rx="6"
              fill="var(--cream-2)"
              stroke="var(--pp-line)"
              strokeWidth="1.2"
            />
          </svg>
          <p className="m-0 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={`/preview/${encodeURIComponent(slug)}/`}
              target="_blank"
              rel="noreferrer"
              className={shared.pillLinkPrimary}
            >
              预览新版
            </Link>
            <Link to={`/demos/${encodeURIComponent(slug)}`} className={shared.pillLink}>
              回到作品页
            </Link>
          </p>
        </div>
      </Page>
    );
  }

  return (
    <Page
      title="编辑作品"
      description="保存后产生新版本并进入复审。旧版本继续对外服务，复审通过才会切换。"
    >
      <section className={'mt-6 ' + shared.sheetTabbed}>
        <h2 className={shared.sheetEar}>修改内容</h2>
        <form className={'flex flex-col gap-5 ' + shared.formSheet} onSubmit={onSubmit}>
          <div className={'flex flex-col gap-4 ' + shared.formSection}>
            <label className={'flex flex-col gap-1.5 ' + shared.fieldLabel}>
              标题
              <Input
                fullWidth
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                required
              />
            </label>

            <label className={'flex flex-col gap-1.5 ' + shared.fieldLabel}>
              简介（可留空）
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={5000}
                rows={4}
              />
            </label>

            <label className={'flex flex-col gap-1.5 ' + shared.fieldLabel}>
              作品类型（换类型请同时选择新文件）
              <Select
                value={demoType}
                options={DEMO_TYPES}
                onChange={setDemoType}
                ariaLabel="作品类型"
              />
            </label>
          </div>

          <div className={'flex flex-col gap-4 ' + shared.formSection}>
            <ClassificationPicker
              value={classificationSlugs}
              onChange={setClassificationSlugs}
              disabled={busy}
              extra={state.kind === 'ok' ? state.demo.classifications.map((c) => c.slug) : []}
            />

            <ModelPicker
              value={modelSlugs}
              onChange={setModelSlugs}
              disabled={busy}
              extra={state.kind === 'ok' ? state.demo.models.map((m) => m.slug) : []}
            />
          </div>

          <div className={'flex flex-col gap-2 ' + shared.formSection}>
            <FileInput
              label="选择新版本文件（不选就只改文字）"
              accept={acceptFor(demoType)}
              file={file}
              onFileChange={setFile}
              maxBytes={MAX_PACKAGE_BYTES}
              onReject={setFileError}
              error={fileError}
              disabled={busy}
            />
          </div>

          <div className={'flex flex-col gap-3 ' + shared.formActions}>
            {error && (
              <p className={'m-0 ' + shared.fieldError} role="alert">
                {error}
              </p>
            )}

            <div>
              <Button type="submit" primary disabled={busy}>
                {busy ? '保存中…（大文件需要一点时间）' : '保存并提交复审'}
              </Button>
            </div>
          </div>
        </form>
      </section>

      <RevisionHistory slug={slug} />
    </Page>
  );
}
