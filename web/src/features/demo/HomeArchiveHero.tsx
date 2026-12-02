import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui';
import { FrostedStackFolder, type StackFolderItem } from '@/features/demo/FrostedStackFolder';
import { breakpointFor, frontRect, stackCssVars } from '@/features/demo/stack-geometry';
import styles from '@/routes/HomePage.module.css';

export const VISIBLE_STACK_SLOTS = 4;

const TIMING = {
  hover: 110,
  arrive: 150,
  open: 300,
  recycle: 420,
  settle: 470,
  intro: 280,
  autoCycle: 6000,
} as const;

export interface ArchiveEntry {
  id: string;
  code: string;
  label: string;
  dimension?: string;
  slug?: string;
  dimensionLabel: string;
  count: number;
  href: string;
  folderItem: StackFolderItem;
}

interface RingSlot {
  ringKey: number;
  entryId: string;
  slot: number;
  rel: 'active' | 'behind';
  open: boolean;
  leaving: boolean;
  returning: boolean;
  arriving: boolean;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function makeSlot(ringKey: number, slot: number, entryId: string, open = false): RingSlot {
  return {
    ringKey,
    entryId,
    slot,
    rel: slot === 0 ? 'active' : 'behind',
    open,
    leaving: false,
    returning: false,
    arriving: false,
  };
}

/** 管理 4 层 3D 磨砂文件夹的队列轮转、悬停防抖、柔和自动轮播与切换节奏。 */
export function useArchiveStack(entries: readonly ArchiveEntry[], paused = false) {
  const entryMap = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const allIds = useMemo(() => entries.map((e) => e.id), [entries]);
  const cycleEntries = useMemo(
    () => entries.filter((e) => !e.id.startsWith('pad-')).slice(0, 6),
    [entries],
  );

  const [slots, setSlots] = useState<RingSlot[]>(() =>
    Array.from({ length: VISIBLE_STACK_SLOTS }, (_, i) =>
      makeSlot(i, i, allIds[i % allIds.length]),
    ),
  );
  const [activeId, setActiveId] = useState<string>(() => allIds[0] ?? 'all');
  const [captionId, setCaptionId] = useState<string>(() => allIds[0] ?? 'all');
  const [captionSwitching, setCaptionSwitching] = useState(false);

  const queueRef = useRef<string[]>(allIds);
  const activeIdRef = useRef(activeId);
  const switchingRef = useRef(false);
  const pendingIdRef = useRef<string | null>(null);
  const timersRef = useRef<number[]>([]);
  const hoverTimerRef = useRef<number | null>(null);
  const capTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const valid = new Set(allIds);
    const current = valid.has(activeIdRef.current) ? activeIdRef.current : allIds[0];
    const nextQueue = [current, ...allIds.filter((id) => id !== current)];
    queueRef.current = nextQueue;
    activeIdRef.current = current;
    setActiveId(current);
    setCaptionId((prev) => (valid.has(prev) ? prev : current));
    if (!switchingRef.current) {
      setSlots((prev) =>
        prev.map((s) => ({ ...s, entryId: nextQueue[s.slot % nextQueue.length] })),
      );
    }
  }, [allIds]);

  useEffect(() => {
    const openFirst = () =>
      setSlots((prev) => prev.map((s) => (s.slot === 0 ? { ...s, open: true } : s)));
    if (prefersReducedMotion()) {
      openFirst();
      return;
    }
    const id = window.setTimeout(openFirst, TIMING.intro);
    return () => window.clearTimeout(id);
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(
    () => () => {
      clearTimers();
      if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
      if (capTimerRef.current !== null) window.clearTimeout(capTimerRef.current);
    },
    [clearTimers],
  );

  const selectCategory = useCallback(
    (targetId: string) => {
      if (!targetId || !entryMap.has(targetId) || targetId === activeIdRef.current) return;
      if (switchingRef.current) {
        pendingIdRef.current = targetId;
        return;
      }
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }
      clearTimers();

      const oldId = activeIdRef.current;
      const nextQueue = [
        targetId,
        ...queueRef.current.filter((id) => id !== targetId && id !== oldId),
        oldId,
      ];
      queueRef.current = nextQueue;
      activeIdRef.current = targetId;
      setActiveId(targetId);

      if (capTimerRef.current !== null) window.clearTimeout(capTimerRef.current);
      setCaptionSwitching(true);
      capTimerRef.current = window.setTimeout(() => {
        capTimerRef.current = null;
        setCaptionId(targetId);
        setCaptionSwitching(false);
      }, 120);

      if (prefersReducedMotion()) {
        setSlots((prev) =>
          prev.map((s) => {
            const next = s.slot === 0 ? 3 : s.slot - 1;
            return makeSlot(s.ringKey, next, nextQueue[next % nextQueue.length], next === 0);
          }),
        );
        return;
      }

      switchingRef.current = true;
      setSlots((prev) =>
        prev.map((s) => {
          if (s.slot === 0) {
            return { ...s, open: false, leaving: true, arriving: false, returning: false };
          }
          const next = s.slot - 1;
          return {
            ...makeSlot(s.ringKey, next, nextQueue[next % nextQueue.length]),
            arriving: next === 0,
          };
        }),
      );

      timersRef.current.push(
        window.setTimeout(() => {
          setSlots((prev) => prev.map((s) => (s.arriving ? { ...s, arriving: false } : s)));
        }, TIMING.arrive),
        window.setTimeout(() => {
          setSlots((prev) =>
            prev.map((s) => (s.slot === 0 && !s.leaving ? { ...s, open: true } : s)),
          );
        }, TIMING.open),
        window.setTimeout(() => {
          const tailId = queueRef.current[3 % queueRef.current.length];
          setSlots((prev) =>
            prev.map((s) =>
              s.leaving
                ? { ...s, leaving: false, returning: true, slot: 3, rel: 'behind', entryId: tailId }
                : s,
            ),
          );
          timersRef.current.push(
            window.setTimeout(() => {
              setSlots((prev) => prev.map((s) => (s.returning ? { ...s, returning: false } : s)));
            }, 40),
          );
        }, TIMING.recycle),
        window.setTimeout(() => {
          switchingRef.current = false;
          const pending = pendingIdRef.current;
          pendingIdRef.current = null;
          if (pending && pending !== activeIdRef.current) selectCategory(pending);
        }, TIMING.settle),
      );
    },
    [clearTimers, entryMap],
  );

  const hoverSelect = useCallback(
    (id: string) => {
      if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = window.setTimeout(() => {
        hoverTimerRef.current = null;
        selectCategory(id);
      }, TIMING.hover);
    },
    [selectCategory],
  );

  const abandonHover = useCallback((id: string) => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (pendingIdRef.current === id) pendingIdRef.current = null;
  }, []);

  useEffect(() => {
    if (paused || cycleEntries.length <= 1 || prefersReducedMotion()) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'hidden' || switchingRef.current) return;
      const idx = cycleEntries.findIndex((e) => e.id === activeIdRef.current);
      const next = cycleEntries[(idx + 1 + cycleEntries.length) % cycleEntries.length];
      if (next) selectCategory(next.id);
    }, TIMING.autoCycle);
    return () => window.clearInterval(id);
  }, [cycleEntries, paused, selectCategory]);

  return {
    slots,
    activeId,
    activeEntry: entryMap.get(activeId) ?? entries[0],
    captionEntry: entryMap.get(captionId) ?? entries[0],
    captionSwitching,
    entryMap,
    cycleEntries,
    selectCategory,
    hoverSelect,
    abandonHover,
  };
}

export type ArchiveStackState = ReturnType<typeof useArchiveStack>;

export interface HomeArchiveStageProps {
  entries: readonly ArchiveEntry[];
  stack: ArchiveStackState;
}

/** 首页左侧 3D 磨砂 PP 档案叠堆舞台（几何自适配 + 桌面端指针视差 + 状态胶囊与轮播指示）。 */
export function HomeArchiveStage({ entries, stack }: HomeArchiveStageProps) {
  const {
    entryMap,
    slots,
    activeId,
    activeEntry,
    captionEntry,
    captionSwitching,
    cycleEntries,
    selectCategory,
  } = stack;
  const stageRef = useRef<HTMLDivElement>(null);
  const stackStageRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLSpanElement>(null);

  const [stageVars, setStageVars] = useState<Record<string, string>>(() =>
    stackCssVars(breakpointFor(typeof window === 'undefined' ? 1440 : window.innerWidth)),
  );
  const [hitRect, setHitRect] = useState(() => {
    const bp = breakpointFor(typeof window === 'undefined' ? 1440 : window.innerWidth);
    return frontRect(bp, bp.stage.w, bp.stage.h);
  });

  useEffect(() => {
    const el = stackStageRef.current;
    if (!el) return;
    const apply = () => {
      const bp = breakpointFor(window.innerWidth);
      const w = el.clientWidth || bp.stage.w;
      const h = el.clientHeight || bp.stage.h;
      setStageVars(stackCssVars(bp, w, h));
      setHitRect(frontRect(bp, w, h));
    };
    apply();

    let resizeTimer: number | null = null;
    const onResize = () => {
      if (resizeTimer !== null) return;
      resizeTimer = window.setTimeout(() => {
        resizeTimer = null;
        apply();
      }, 80);
    };
    window.addEventListener('resize', onResize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null;
    ro?.observe(el);
    return () => {
      window.removeEventListener('resize', onResize);
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      ro?.disconnect();
    };
  }, []);

  const tiltRafRef = useRef(0);
  const tiltRef = useRef({ x: 0, y: 0, nx: 0, tx: 0, ty: 0, tnx: 0, lastTs: 0 });

  const startTiltLoop = useCallback(() => {
    if (tiltRafRef.current) return;
    const tick = (now: number) => {
      tiltRafRef.current = 0;
      const el = stackRef.current;
      if (!el) return;
      const st = tiltRef.current;
      const dt = st.lastTs ? Math.min(0.05, (now - st.lastTs) / 1000) : 1 / 60;
      st.lastTs = now;
      const k = 1 - Math.exp(-10 * dt);
      st.x += (st.tx - st.x) * k;
      st.y += (st.ty - st.y) * k;
      st.nx += (st.tnx - st.nx) * k;
      el.style.setProperty('--tilt-x', `${st.x.toFixed(3)}deg`);
      el.style.setProperty('--tilt-y', `${st.y.toFixed(3)}deg`);
      el.style.setProperty('--tilt-nx', st.nx.toFixed(3));
      if (
        Math.abs(st.tx - st.x) > 0.02 ||
        Math.abs(st.ty - st.y) > 0.02 ||
        Math.abs(st.tnx - st.nx) > 0.01
      ) {
        tiltRafRef.current = window.requestAnimationFrame(tick);
      } else {
        st.x = st.tx;
        st.y = st.ty;
        st.nx = st.tnx;
        st.lastTs = 0;
      }
    };
    tiltRef.current.lastTs = 0;
    tiltRafRef.current = window.requestAnimationFrame(tick);
  }, []);

  useEffect(
    () => () => {
      if (tiltRafRef.current) window.cancelAnimationFrame(tiltRafRef.current);
    },
    [],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (prefersReducedMotion() || (event.pointerType && event.pointerType !== 'mouse')) return;
      const el = stageRef.current;
      if (!el) return;
      const bp = breakpointFor(window.innerWidth);
      if (bp.tilt.x === 0 && bp.tilt.y === 0) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = (event.clientX - r.left) / r.width - 0.5;
      const ny = (event.clientY - r.top) / r.height - 0.5;
      tiltRef.current.tx = -ny * bp.tilt.x * 2;
      tiltRef.current.ty = nx * bp.tilt.y * 2;
      tiltRef.current.tnx = nx * 2;
      startTiltLoop();
    },
    [startTiltLoop],
  );

  const onPointerLeave = useCallback(() => {
    tiltRef.current.tx = 0;
    tiltRef.current.ty = 0;
    tiltRef.current.tnx = 0;
    startTiltLoop();
  }, [startTiltLoop]);

  return (
    <div
      ref={stageRef}
      className="relative flex min-w-0 flex-col items-center justify-center gap-1.5"
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <div ref={stackStageRef} className={styles.stackStage} style={stageVars as CSSProperties}>
        <span className="stack-floor-shadow" aria-hidden="true" />
        <span ref={stackRef} className="folder-stack">
          {slots.map((slotItem) => {
            const entry = entryMap.get(slotItem.entryId) ?? entries[slotItem.slot % entries.length];
            return (
              <FrostedStackFolder
                key={slotItem.ringKey}
                item={entry.folderItem}
                slot={slotItem.slot}
                rel={slotItem.rel}
                open={slotItem.open}
                leaving={slotItem.leaving}
                returning={slotItem.returning}
                arriving={slotItem.arriving}
              />
            );
          })}
        </span>
        <Link
          to={activeEntry.href}
          className="absolute z-[90] cursor-pointer rounded-[28px] focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-[var(--signal)]"
          style={{
            left: `${hitRect.left}px`,
            top: `${hitRect.top}px`,
            width: `${hitRect.width}px`,
            height: `${hitRect.height}px`,
          }}
          aria-label="进入当前档案分类作品库"
        />
      </div>

      <p
        className={
          styles.stageCaption + (captionSwitching ? ' ' + styles.stageCaptionSwitching : '')
        }
        aria-live="polite"
      >
        <i
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--signal)] shadow-[0_0_0_3px_var(--signal-soft)]"
          aria-hidden="true"
        />
        <span>
          <strong>{captionEntry.label}</strong>
          {' · '}
          {captionEntry.dimensionLabel}
          {captionEntry.count > 0 ? ` · 共 ${captionEntry.count} 件` : ''}
        </span>
      </p>

      {cycleEntries.length > 1 ? (
        <div
          className="mt-0.5 inline-flex items-center justify-center gap-0.5"
          role="group"
          aria-label="档案栈快速切换"
        >
          {cycleEntries.map((entry) => {
            const isActive = activeId === entry.id;
            return (
              <Button
                key={entry.id}
                inline
                className={styles.stageDotBtn}
                aria-label={`切换到 ${entry.label}`}
                aria-pressed={isActive}
                onClick={() => selectCategory(entry.id)}
              >
                <span
                  className={
                    styles.stageDotPill + (isActive ? ' ' + styles.stageDotPillActive : '')
                  }
                  aria-hidden="true"
                />
              </Button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
