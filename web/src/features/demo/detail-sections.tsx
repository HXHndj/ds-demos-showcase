import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui';
import type { DemoDetail } from '@/api';
import { FolderShell } from '@/features/demo/folder-shape';
import styles from '@/routes/detail-pages.module.css';

export function BackPillButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="mb-4">
      <Button type="button" onClick={onClick} className={styles.backPill}>
        <svg
          className={'h-3.5 w-3.5 shrink-0 ' + styles.backIcon}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M10 3.5L5.5 8 10 12.5" />
        </svg>
        <span>返回上一页</span>
      </Button>
    </div>
  );
}

/** 详情页左上磨砂 PP 档案标题夹：耳签标出分类与形态，内页放纸片封面、衬线题名与作者日期。 */
export function DemoHeader({
  demo,
  title,
  formatDay,
}: {
  demo: DemoDetail;
  title: string;
  formatDay: (iso: string) => string;
}) {
  return (
    <header className={`pp-filed ${styles.demoHeadFolder}`}>
      <p className={`pp-filed__ear pp-ear pp-ear--start ${styles.demoHeadEar}`}>
        <span>{demo.classifications[0]?.label ?? '作品档案'}</span>
        <span className="opacity-55" aria-hidden="true">
          ·
        </span>
        <span className={styles.mono}>{demo.demoType}</span>
      </p>
      <div className={styles.demoHeadCard}>
        <div className="relative z-[1] flex min-w-0 items-center gap-4">
          {demo.coverUrl ? <PaperThumb coverUrl={demo.coverUrl} /> : null}
          <div className="min-w-0 flex-1">
            <h1 className={styles.demoHeadTitle}>{title}</h1>
            <p className="m-0 mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[13px] text-[var(--ink-3)]">
              <span>
                作者{' '}
                {demo.author.username ? (
                  <Link to={'/u/' + demo.author.username} className={styles.textLink}>
                    {demo.author.displayName || demo.author.username}
                  </Link>
                ) : (
                  demo.author.displayName || '（未知作者）'
                )}
              </span>
              <span className="text-[var(--ink-5)]" aria-hidden="true">
                ·
              </span>
              <span className={styles.mono}>
                {demo.publishedAt
                  ? `发布 ${formatDay(demo.publishedAt)}`
                  : `创建于 ${formatDay(demo.createdAt)}`}
                {demo.updatedAt !== demo.createdAt && ` · 更新 ${formatDay(demo.updatedAt)}`}
              </span>
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}

export interface DemoPreviewProps {
  slug: string;
  coverUrl?: string | null;
  tabLabel?: string;
  demoType?: string;
  wideStage?: boolean;
  onToggleWide?: () => void;
}

/**
 * 作品预览。
 *
 * # 两道隔离，缺一不可
 *
 * 第一道是服务端给的 `Content-Security-Policy: sandbox …`（见 `preview.go`），
 * 它对「直接在新标签页打开」也生效——那正是 iframe 属性管不到的场景。
 *
 * 第二道就是这里的 `sandbox` 属性。**绝不能加 `allow-same-origin`**：
 * 预览与主站同源，加上它等于把沙箱拆了——脚本能读主站的 DOM、localStorage
 * 和 cookie，一句 `fetch` 就能带着用户身份去调审核接口。
 *
 * 也不加 `allow-top-navigation`：那让作品能把整个标签页导航走。
 */
export function DemoPreview({
  slug,
  coverUrl,
  tabLabel,
  demoType,
  wideStage = false,
  onToggleWide,
}: DemoPreviewProps) {
  const src = `/preview/${encodeURIComponent(slug)}/`;
  const frameRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
  }, [src]);

  const enterFullscreen = () => {
    void viewportRef.current?.requestFullscreen?.();
  };

  return (
    <section className="mt-5">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="m-0 text-[13px] font-medium tracking-[0.02em] text-[var(--ink-4)]">预览</h2>
      </div>
      <div ref={frameRef} className="pp-stage-frame">
        <div className="pp-stage-frame__shape-wrap" aria-hidden="true">
          <FolderShell
            preset="stage"
            tabLabel={tabLabel ?? '运行台'}
            tabAside={demoType}
            hostRef={frameRef}
            className="pp-stage-frame__shape"
          />
        </div>

        <div className="pp-stage-frame__bar">
          {onToggleWide ? (
            <Button
              type="button"
              size="sm"
              ghost
              onClick={onToggleWide}
              className={styles.stageBarBtn + ' ' + styles.wideToggleBtn}
            >
              {wideStage ? '收起宽屏' : '宽屏展开'}
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            ghost
            onClick={enterFullscreen}
            className={styles.stageBarBtn}
          >
            全屏运行
          </Button>
          <Link to={src} target="_blank" rel="noreferrer" className={styles.stageLink}>
            新标签页打开
          </Link>
        </div>

        <div ref={viewportRef} className="pp-stage-frame__viewport">
          {coverUrl ? (
            <span className={`pp-stage-frame__cover${loaded ? ' is-done' : ''}`} aria-hidden="true">
              <img src={coverUrl} alt="" decoding="async" />
            </span>
          ) : null}
          <iframe
            src={src}
            title="作品预览"
            sandbox="allow-scripts allow-forms allow-popups allow-modals allow-pointer-lock"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
          />
        </div>
      </div>
    </section>
  );
}

/** 外链作品入口：没有本站内容，给明确的外跳按钮而不嵌 iframe。 */
export function OffsiteBlock({ slug }: { slug: string }) {
  return (
    <section className={'mt-5 space-y-2 ' + styles.offsite}>
      <h2 className="m-0 text-[13px] font-medium tracking-[0.02em] text-[var(--ink-4)]">
        作品在外部站点
      </h2>
      <p className="m-0 text-sm text-[var(--ink-3)]">
        这类作品的内容不在本站，点下面的按钮会跳转到作者提供的地址。
      </p>
      <div>
        <Link
          to={`/preview/${encodeURIComponent(slug)}/`}
          target="_blank"
          rel="noreferrer"
          className={styles.pillLink}
        >
          打开作品
        </Link>
      </div>
    </section>
  );
}

/**
 * 下载入口。
 *
 * # 为什么用 downloadable 而不是自己按 demoType 判断
 *
 * 「能不能下」不是「类型是什么」的函数：外链作品没有本站文件、墓碑态不承载内容、
 * 渠道是 hidden 时作品对外不存在。这些判定只在服务端有一份（`GetDemoForDownload`），
 * 前端再推一遍就是第二份事实源，且推错的后果是「按钮点了 404」。
 *
 * # 为什么是 <a download> 而不是 fetch + Blob
 *
 * 服务端已经给了 `Content-Disposition: attachment`，浏览器会直接落盘。
 * 走 fetch 再 `URL.createObjectURL` 要多占一份内存（作品包可能有几十 MB），
 * 而且丢掉「下载进度」这个浏览器原生能力。
 */
export function DemoDownload({ slug }: { slug: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
      <a href={`/download/${encodeURIComponent(slug)}`} download className={styles.pillLinkSm}>
        下载作品
      </a>
      <span className={styles.factNote}>原始上传包（单文件作品为原文件）</span>
    </div>
  );
}

/** 页头封面小纸：只有 coverUrl 非空时才渲染。 */
export function PaperThumb({ coverUrl }: { coverUrl: string }) {
  return (
    <div className={styles.paperThumb}>
      <img src={coverUrl} alt="" />
    </div>
  );
}

/** 作品信息附页里的单条事实行。 */
export function FactRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.factRow}>
      <span className="text-[13px] font-medium text-[var(--ink-4)]">{label}</span>
      <div className="text-sm text-[var(--ink-2)]">{children}</div>
    </div>
  );
}

/**
 * 模型声明后面的版本标记。
 *
 * `checkpoint` 为 null 时显示「未固定」——这是 E06 的硬要求：没填不等于最新版，
 * 留空或写「最新」都是在替作者说一句他没说过的话。有值时给 label，日期放 title，
 * 不占版面（日期常常只到月份，甚至没有）。
 */
export function ModelVersion({
  checkpoint,
}: {
  checkpoint: DemoDetail['models'][number]['checkpoint'];
}) {
  if (!checkpoint) {
    return (
      <span className={'ml-1 ' + styles.factNote} title="作者没有说明用的是哪一版">
        未固定
      </span>
    );
  }
  return (
    <span
      className={'ml-1 ' + styles.factNote}
      title={checkpoint.releasedOn ? `发布于 ${checkpoint.releasedOn}` : '发布日期未知'}
    >
      {checkpoint.label} 版
    </span>
  );
}

/**
 * 模型声明是作者自述，不是平台核验过的结论——文案里说清楚，
 * 否则读者会把它当成「这个作品确实跑在这些模型上」的保证。
 */
export function ModelDeclaration({ models }: { models: DemoDetail['models'] }) {
  if (models.length === 0) return null;
  return (
    <div className={styles.factRow}>
      <p className="m-0 text-sm text-[var(--ink-2)]">
        模型声明：
        {models.map((m, i) => (
          <span key={m.slug}>
            {i > 0 ? '、' : ''}
            <Link className={styles.textLink} to={`/models/${m.slug}`}>
              {m.name}
            </Link>
            <ModelVersion checkpoint={m.checkpoint} />
          </span>
        ))}
        <span className={'ml-2 ' + styles.factNote}>（作者自述，未经核验）</span>
      </p>
    </div>
  );
}

// 审核态提示文案。**必须同时看 lifecycleState**：对外内容由 published_revision_id
// 决定、审核态只描述当前版本（迁移 0014 的版本分离），所以「已发布 + 待审」是
// 作者改稿的正常状态——那时作品还在库里、也还发布着，说「不会出现在作品库里、
// 也不能发布」两句都是假的，而作者的下一步很可能就是再去点一次发布。
export function moderationBanner(state: string, lifecycle: string): string {
  if (state === 'pending') {
    return lifecycle === 'published'
      ? '新版本审核中：线上仍是上一版，通过之前这次的改动不会对外生效。'
      : '审核中：通过之前，这条不会出现在作品库里，也不能发布。';
  }
  return lifecycle === 'published'
    ? '新版本未通过审核：线上仍是上一版，改好后重新提交会再次进入待审队列。'
    : '审核未通过：改好之后重新提交，会再次进入待审队列。';
}
