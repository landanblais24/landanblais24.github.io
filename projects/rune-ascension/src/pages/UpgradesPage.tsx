import { useRef, useState, type CSSProperties } from 'react';
import { NAV_BY_ID } from '../config/navigation';
import { BRANCHES, UPGRADE_BY_ID, UPGRADE_NODES, type BranchId } from '../config/upgrades';
import { PageHeader } from '../components/layout/PageHeader';
import { UpgradeDetail } from '../components/upgrades/UpgradeDetail';
import { UpgradeTreeView } from '../components/upgrades/UpgradeTreeView';
import { Panel } from '../components/ui/Panel';
import { Icon } from '../components/ui/Icon';
import { useFormat, useGame } from '../hooks/useGame';
import { getNodeStatus, getTreeProgress } from '../systems/upgrades';

const BRANCH_ORDER: BranchId[] = ['runes', 'expansion', 'gems', 'special', 'equipment', 'expeditions'];

let focusKey = 1;

export function UpgradesPage() {
  const game = useGame();
  const f = useFormat();
  const [selected, setSelected] = useState<string>('core');
  const [focus, setFocus] = useState<{ branch: BranchId; key: number } | null>(null);
  const progress = getTreeProgress(game);
  const affordable = UPGRADE_NODES.filter((n) => getNodeStatus(game, n).affordable).length;
  const node = UPGRADE_BY_ID[selected] ?? UPGRADE_BY_ID.core;
  const sideRef = useRef<HTMLDivElement>(null);

  const select = (id: string) => {
    setSelected(id);
    // When the details sit below the tree (narrow screens), bring them into view.
    if (window.matchMedia('(max-width: 1100px)').matches) sideRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return (
    <div className="page">
      <PageHeader item={NAV_BY_ID.upgrades} />

      <div className="collection-bar">
        <span className="chip" style={{ '--accent': '#38bdf8' } as CSSProperties}>
          <Icon name="gem" size={15} /> {f.num(game.currencies.gems)} Gems
        </span>
        <span className="chip" style={{ '--accent': '#34d399' } as CSSProperties}>
          Levels {progress.levels}/{progress.maxLevels}
        </span>
        <span className="chip" style={{ '--accent': '#a78bfa' } as CSSProperties}>
          Nodes {progress.nodesOwned}/{progress.nodes}
        </span>
        {affordable > 0 && (
          <span className="chip chip--pulse" style={{ '--accent': '#facc15' } as CSSProperties}>
            {affordable} affordable now
          </span>
        )}
      </div>

      <div className="branch-legend">
        {BRANCH_ORDER.map((id) => {
          const b = BRANCHES[id];
          const nodes = UPGRADE_NODES.filter((n) => n.branch === id);
          const owned = nodes.reduce((a, n) => a + (game.upgrades[n.id] ?? 0), 0);
          const max = nodes.reduce((a, n) => a + n.maxLevel, 0);
          return (
            <button
              key={id}
              type="button"
              className="branch-legend__item"
              style={{ '--accent': b.color, '--accent-2': b.color2 } as CSSProperties}
              onClick={() => setFocus({ branch: id, key: focusKey++ })}
              title={`Show the ${b.name} branch`}
            >
              <span className="branch-legend__dot" />
              {b.name}
              <span className="muted small">
                {owned}/{max}
              </span>
            </button>
          );
        })}
      </div>

      <div className="upgrades-layout">
        <Panel className="tree-panel" title="Upgrade Tree" icon="tree" accent="#34d399" accent2="#22d3ee">
          <UpgradeTreeView selected={selected} onSelect={select} focusBranch={focus} />
        </Panel>
        <div ref={sideRef} className="upg-side">
          <Panel title="Selected upgrade" icon="sparkle" accent={BRANCHES[node.branch].color} accent2={BRANCHES[node.branch].color2}>
            <UpgradeDetail node={node} />
          </Panel>
        </div>
      </div>
    </div>
  );
}
