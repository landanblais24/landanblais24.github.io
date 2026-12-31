import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type WheelEvent } from 'react';
import { BRANCHES, UPGRADE_BY_ID, UPGRADE_NODES, type BranchId } from '../../config/upgrades';
import { useFormat, useGame, useGameEvent } from '../../hooks/useGame';
import { getNodeStatus, type NodeStatus } from '../../systems/upgrades';
import { Icon } from '../ui/Icon';

/** Distance between grid cells in world pixels. */
const GAP = 138;
const MIN_SCALE = 0.35;
const MAX_SCALE = 1.8;
const DRAG_THRESHOLD = 6;
const READABLE_SCALE = 0.72;

interface View {
  x: number;
  y: number;
  scale: number;
}

const bounds = UPGRADE_NODES.reduce(
  (b, n) => ({ minX: Math.min(b.minX, n.x), maxX: Math.max(b.maxX, n.x), minY: Math.min(b.minY, n.y), maxY: Math.max(b.maxY, n.y) }),
  { minX: 0, maxX: 0, minY: 0, maxY: 0 },
);

const EDGES = UPGRADE_NODES.flatMap((n) => n.requires.map((from) => ({ from: UPGRADE_BY_ID[from], to: n })));

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** View that fits the whole tree (or one branch) into a viewport. */
function fitView(width: number, height: number, branch?: BranchId): View {
  // A branch is framed by its own nodes (the core can sit far away, e.g. below the Rune Expansion branch).
  const own = branch ? UPGRADE_NODES.filter((n) => n.branch === branch) : [];
  const nodes = own.length > 0 ? own : UPGRADE_NODES;
  const minX = Math.min(...nodes.map((n) => n.x));
  const maxX = Math.max(...nodes.map((n) => n.x));
  const minY = Math.min(...nodes.map((n) => n.y));
  const maxY = Math.max(...nodes.map((n) => n.y));
  const worldW = (maxX - minX + 1.4) * GAP;
  const worldH = (maxY - minY + 1.6) * GAP;
  const fitScale = Math.min(width / worldW, height / worldH);
  // On small screens the whole tree would be unreadable: start readable around the core instead.
  if (!branch && fitScale < READABLE_SCALE) return { x: 0, y: 0, scale: READABLE_SCALE };
  const scale = clamp(fitScale, branch ? READABLE_SCALE : MIN_SCALE, branch ? 1.15 : 1);
  return { x: -((minX + maxX) / 2) * GAP * scale, y: -((minY + maxY) / 2) * GAP * scale, scale };
}

interface Props {
  selected: string | null;
  onSelect: (id: string) => void;
  focusBranch: { branch: BranchId; key: number } | null;
}

let burstCounter = 1;

export function UpgradeTreeView({ selected, onSelect, focusBranch }: Props) {
  const game = useGame();
  const f = useFormat();
  const viewportRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 0.8 });
  const [dragging, setDragging] = useState(false);
  const [bursts, setBursts] = useState<Record<string, number>>({});
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ startX: number; startY: number; view: View; moved: boolean; pinchDist?: number } | null>(null);
  const suppressClick = useRef(false);

  const statuses = useMemo(() => {
    const out: Record<string, NodeStatus> = {};
    for (const n of UPGRADE_NODES) out[n.id] = getNodeStatus(game, n);
    return out;
  }, [game]);

  const fit = useCallback((branch?: BranchId) => {
    const el = viewportRef.current;
    if (el) setView(fitView(el.clientWidth, el.clientHeight, branch));
  }, []);

  useLayoutEffect(() => fit(), [fit]);
  useEffect(() => {
    if (focusBranch) fit(focusBranch.branch);
  }, [focusBranch, fit]);

  useGameEvent((event) => {
    if (event.type === 'upgrade') setBursts((b) => ({ ...b, [event.id]: burstCounter++ }));
  });

  /** Zooms by `factor` keeping the point (px, py), relative to the viewport centre, in place. */
  const zoomAt = useCallback((factor: number, px = 0, py = 0) => {
    setView((v) => {
      const scale = clamp(v.scale * factor, MIN_SCALE, MAX_SCALE);
      const k = scale / v.scale;
      return { scale, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }, []);

  const relative = (clientX: number, clientY: number) => {
    const rect = viewportRef.current!.getBoundingClientRect();
    return { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 };
  };

  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    const p = relative(e.clientX, e.clientY);
    zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, p.x, p.y);
  };

  // Block page scrolling while the wheel is over the tree (React's wheel listener is passive).
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const block = (e: globalThis.WheelEvent) => e.preventDefault();
    el.addEventListener('wheel', block, { passive: false });
    return () => el.removeEventListener('wheel', block);
  }, []);

  const pinchDistance = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    suppressClick.current = false;
    gesture.current = {
      startX: e.clientX,
      startY: e.clientY,
      view,
      moved: false,
      pinchDist: pointers.current.size === 2 ? pinchDistance() : undefined,
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;

    if (pointers.current.size === 2 && g.pinchDist) {
      const [a, b] = [...pointers.current.values()];
      const mid = relative((a.x + b.x) / 2, (a.y + b.y) / 2);
      const scale = clamp(g.view.scale * (pinchDistance() / g.pinchDist), MIN_SCALE, MAX_SCALE);
      const k = scale / g.view.scale;
      setView({ scale, x: mid.x - (mid.x - g.view.x) * k, y: mid.y - (mid.y - g.view.y) * k });
      g.moved = true;
      return;
    }

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (!g.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!g.moved) {
      g.moved = true;
      setDragging(true);
      viewportRef.current?.setPointerCapture(e.pointerId);
    }
    setView({ ...g.view, x: g.view.x + dx, y: g.view.y + dy });
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (gesture.current?.moved) suppressClick.current = true;
    if (pointers.current.size === 0) {
      gesture.current = null;
      setDragging(false);
    } else if (gesture.current) {
      // One finger lifted after a pinch: continue as a pan from here.
      const [p] = [...pointers.current.values()];
      gesture.current = { startX: p.x, startY: p.y, view, moved: true };
    }
  };

  const handleNodeClick = (id: string) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    onSelect(id);
  };

  const layerStyle: CSSProperties = { transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` };
  const svgBox = {
    x: (bounds.minX - 1) * GAP,
    y: (bounds.minY - 1) * GAP,
    w: (bounds.maxX - bounds.minX + 2) * GAP,
    h: (bounds.maxY - bounds.minY + 2) * GAP,
  };

  return (
    <div
      ref={viewportRef}
      className={`tree ${dragging ? 'tree--dragging' : ''}`}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div className="tree__layer" style={layerStyle}>
        <svg
          className="tree__lines"
          style={{ left: svgBox.x, top: svgBox.y }}
          width={svgBox.w}
          height={svgBox.h}
          viewBox={`${svgBox.x} ${svgBox.y} ${svgBox.w} ${svgBox.h}`}
        >
          {EDGES.map(({ from, to }) => {
            const fromOwned = statuses[from.id].level > 0;
            const toOwned = statuses[to.id].level > 0;
            const sealed = statuses[to.id].state === 'sealed';
            const cls = toOwned ? 'owned' : fromOwned && !sealed ? 'ready' : 'locked';
            const branch = BRANCHES[to.branch];
            return (
              <line
                key={`${from.id}-${to.id}`}
                className={`tree__line tree__line--${cls}`}
                x1={from.x * GAP}
                y1={from.y * GAP}
                x2={to.x * GAP}
                y2={to.y * GAP}
                style={{ '--line': branch.color } as CSSProperties}
              />
            );
          })}
        </svg>

        {UPGRADE_NODES.map((node) => {
          const st = statuses[node.id];
          const branch = BRANCHES[node.branch];
          const progress = st.level / node.maxLevel;
          const classes = [
            'tree-node',
            `tree-node--${st.state}`,
            st.level > 0 ? 'tree-node--owned' : '',
            st.affordable ? 'tree-node--affordable' : '',
            selected === node.id ? 'tree-node--selected' : '',
            node.id === 'core' ? 'tree-node--core' : '',
          ].join(' ');
          const style = {
            left: node.x * GAP,
            top: node.y * GAP,
            '--accent': branch.color,
            '--accent-2': branch.color2,
            '--progress': progress,
          } as CSSProperties;
          return (
            <button
              key={node.id}
              type="button"
              className={classes}
              style={style}
              onClick={() => handleNodeClick(node.id)}
              aria-label={`${node.name}, level ${st.level} of ${node.maxLevel}`}
              aria-pressed={selected === node.id}
            >
              <span className="tree-node__ring" />
              <span className="tree-node__core">
                <Icon name={st.state === 'sealed' ? 'lock' : node.icon} size={node.id === 'core' ? 34 : 28} />
              </span>
              {bursts[node.id] && (
                <span key={bursts[node.id]} className="tree-node__burst">
                  {Array.from({ length: 10 }, (_, i) => (
                    <i key={i} style={{ '--a': `${i * 36}deg` } as CSSProperties} />
                  ))}
                </span>
              )}
              <span className="tree-node__level">{st.state === 'maxed' ? 'MAX' : `${st.level}/${node.maxLevel}`}</span>
              <span className="tree-node__name">{node.name}</span>
              {st.state === 'available' && <span className="tree-node__cost">{f.num(st.cost)}</span>}
            </button>
          );
        })}
      </div>

      <div className="tree__controls">
        <button type="button" className="tree__ctl" onClick={() => zoomAt(1.2)} aria-label="Zoom in">
          +
        </button>
        <button type="button" className="tree__ctl" onClick={() => zoomAt(1 / 1.2)} aria-label="Zoom out">
          −
        </button>
        <button type="button" className="tree__ctl tree__ctl--wide" onClick={() => fit()} aria-label="Show the whole tree">
          Fit
        </button>
      </div>
      <div className="tree__hint">Drag to move · Scroll or pinch to zoom</div>
    </div>
  );
}
