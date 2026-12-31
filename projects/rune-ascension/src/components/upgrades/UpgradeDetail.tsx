import { getUnlockPrestiges, getUnlockRebirths } from '../../systems/prestigeEffects';
import type { CSSProperties } from 'react';
import { BRANCHES, UPGRADE_BY_ID, type UpgradeNode } from '../../config/upgrades';
import { CATEGORY_BY_ID } from '../../config/runes';
import { useFormat, useGame, useStore } from '../../hooks/useGame';
import { getNodeStatus } from '../../systems/upgrades';
import { playSfx } from '../../utils/audio';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { ProgressBar } from '../ui/ProgressBar';
import { describeEffect, sealedReason } from './upgradeUi';

export function UpgradeDetail({ node }: { node: UpgradeNode }) {
  const store = useStore();
  const game = useGame();
  const f = useFormat();
  const st = getNodeStatus(game, node);
  const branch = BRANCHES[node.branch];
  const maxed = st.state === 'maxed';
  const accent = { '--accent': branch.color, '--accent-2': branch.color2 } as CSSProperties;

  const buy = (max: boolean) => {
    const failed = max ? store.buyUpgradeMax(node.id) === 0 : store.buyUpgrade(node.id) !== null;
    if (failed) {
      playSfx('error');
      store.toast(st.state === 'available' ? 'Not enough Gems.' : 'This upgrade is locked.', 'error');
    }
  };

  let buyNote = '';
  if (st.state === 'sealed') buyNote = sealedReason(node);
  else if (st.state === 'locked') buyNote = 'Meet the requirements below first';
  else if (st.state === 'available' && !st.affordable) buyNote = `Need ${f.num(st.cost - game.currencies.gems)} more Gems`;

  return (
    <div className="upg-detail" style={accent}>
      <div className="upg-detail__head">
        <span className={`upg-detail__icon ${maxed ? 'upg-detail__icon--max' : ''}`}>
          <Icon name={st.state === 'sealed' ? 'lock' : node.icon} size={34} />
        </span>
        <div>
          <h3 className="upg-detail__name">{node.name}</h3>
          <span className="upg-detail__branch">{branch.name} branch</span>
        </div>
      </div>

      <p className="upg-detail__desc">{node.description}</p>

      <div className="upg-detail__level">
        <span>Level</span>
        <strong>
          {st.level}/{node.maxLevel}
        </strong>
        {maxed && <span className="rune-detail__maxed">MAX LEVEL</span>}
      </div>
      <ProgressBar value={st.level / node.maxLevel} color={branch.color} color2={branch.color2} height={10} />

      <div className="upg-detail__effects">
        <div>
          <span className="muted small">Now</span>
          <strong>{st.level > 0 ? describeEffect(node, st.level, f) : 'Nothing yet'}</strong>
        </div>
        {!maxed && (
          <>
            <Icon name="chevron" size={18} className="upg-detail__arrow" />
            <div>
              <span className="muted small">Next level</span>
              <strong className="upg-detail__next">{describeEffect(node, st.level + 1, f)}</strong>
            </div>
          </>
        )}
      </div>

      {(node.requires.length > 0 || node.minRebirths || node.minPrestiges || node.requiresSystem || node.requiresCategory || node.minBulk !== undefined) && (
        <ul className="upg-detail__reqs">
          {node.requires.map((id) => {
            const ok = (game.upgrades[id] ?? 0) > 0;
            return (
              <li key={id} className={ok ? 'ok' : ''}>
                <Icon name={ok ? 'check' : 'lock'} size={14} /> {UPGRADE_BY_ID[id].name}
              </li>
            );
          })}
          {node.minRebirths ? (
            <li className={st.rebirthsNeeded === 0 ? 'ok' : ''}>
              <Icon name={st.rebirthsNeeded === 0 ? 'check' : 'lock'} size={14} /> {f.count(node.minRebirths)} Rebirth{node.minRebirths > 1 ? 's' : ''} (
              {f.count(getUnlockRebirths(game))}/{f.count(node.minRebirths)})
            </li>
          ) : null}
          {node.minPrestiges ? (
            <li className={st.prestigesNeeded === 0 ? 'ok' : ''}>
              <Icon name={st.prestigesNeeded === 0 ? 'check' : 'lock'} size={14} /> {node.minPrestiges} Prestige{node.minPrestiges > 1 ? 's' : ''} (
              {getUnlockPrestiges(game)}/{node.minPrestiges})
            </li>
          ) : null}
          {node.requiresCategory && (
            <li className={st.categoryLocked ? '' : 'ok'}>
              <Icon name={st.categoryLocked ? 'lock' : 'check'} size={14} /> {CATEGORY_BY_ID[node.requiresCategory].name} Rune altar unlocked
            </li>
          )}
          {node.minBulk !== undefined && (
            <li className={st.bulkNeeded ? '' : 'ok'}>
              <Icon name={st.bulkNeeded ? 'lock' : 'check'} size={14} /> Rune Bulk Milestone {f.count(node.minBulk)} (best {f.count(game.runes.bestBulk)})
            </li>
          )}
          {node.requiresSystem && st.state === 'sealed' && (
            <li>
              <Icon name="lock" size={14} /> {sealedReason(node)}
            </li>
          )}
        </ul>
      )}

      {!maxed && (
        <div className="upg-detail__buy">
          <div className={`upg-detail__cost ${st.affordable ? '' : 'upg-detail__cost--short'}`}>
            <Icon name="gem" size={18} />
            {Number.isFinite(st.cost) ? f.num(st.cost) : '—'}
          </div>
          <div className="upg-detail__btns">
            <Button variant="gem" icon="sparkle" disabled={!st.affordable} onClick={() => buy(false)} sound={null}>
              Upgrade
            </Button>
            {node.maxLevel > 1 && (
              <Button variant="ghost" disabled={!st.affordable} onClick={() => buy(true)} sound={null}>
                Max
              </Button>
            )}
          </div>
          {buyNote && <span className="muted small upg-detail__note">{buyNote}</span>}
        </div>
      )}
    </div>
  );
}
