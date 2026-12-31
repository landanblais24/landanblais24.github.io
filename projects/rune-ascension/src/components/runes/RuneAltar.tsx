import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { RUNE_BY_ID, type RuneCategoryDef } from '../../config/runes';
import { RARITY_INFO } from '../../data/rarities';
import { useFormat, useGame, useGameEvent, useMultipliers, useStore } from '../../hooks/useGame';
import { getBulkAura, nextBulkMilestone } from '../../systems/bulkMilestones';
import { canAfford } from '../../systems/currency';
import { STAT_INFO } from '../../systems/multipliers';
import {
  getBulkAmount,
  getOpenCooldownMs,
  getRuneLevelBonus,
  INDIVIDUAL_RESULTS_LIMIT,
  isAutoOpenUnlocked,
  setAutoOpen,
  statValueAt,
  type CategoryStatus,
  type OpenSummary,
  type RuneDrop,
} from '../../systems/runes';
import { approxNumber, bigMin, floorBig } from '../../utils/bigNum';
import { playSfx } from '../../utils/audio';
import { Button } from '../ui/Button';
import { Toggle } from '../ui/Controls';
import { Icon } from '../ui/Icon';
import { Panel } from '../ui/Panel';
import { ProgressBar } from '../ui/ProgressBar';
import { RuneBadge } from './RuneBadge';
import { describeProgress, describeRequirement, formatLineValue, STAT_COLORS } from './runeUi';

type Tag = 'new' | 'up' | 'max' | 'dup';

interface RevealItem {
  key: string;
  runeId: string;
  count: bigint;
  tag: Tag;
  levels: number;
  level: number;
}

interface Batch {
  key: number;
  summary: OpenSummary;
  items: RevealItem[];
  /** Reward pop-ups were off: show a still summary instead of the animation. */
  quiet: boolean;
}

interface FeedItem {
  key: number;
  runeId: string;
  count: bigint;
}

let batchKey = 1;

function tagOf(drop: RuneDrop): Tag {
  if (drop.isNew) return 'new';
  if (drop.reachedMax) return 'max';
  return drop.levelsGained > 0 ? 'up' : 'dup';
}

/** One entry per Rune (combined), or one per copy for small openings in "individual" mode. */
function revealItems(summary: OpenSummary, individual: boolean): RevealItem[] {
  if (!individual || summary.opened + summary.cloned > INDIVIDUAL_RESULTS_LIMIT) {
    return summary.drops.map((d) => ({ key: d.runeId, runeId: d.runeId, count: d.count, tag: tagOf(d), levels: d.levelsGained, level: d.level }));
  }
  const items: RevealItem[] = [];
  for (const d of summary.drops) {
    const copies = Number(d.count);
    for (let i = 0; i < copies; i++) {
      const first = i === 0;
      const last = i === copies - 1;
      const tag: Tag = first && d.isNew ? 'new' : last && d.reachedMax ? 'max' : last && d.levelsGained > 0 ? 'up' : 'dup';
      items.push({ key: `${d.runeId}-${i}`, runeId: d.runeId, count: 1n, tag, levels: last ? d.levelsGained : 0, level: d.level });
    }
  }
  return items;
}

const TAG_TEXT: Record<Tag, (levels: number) => string> = {
  new: () => 'NEW',
  up: (levels) => `LVL +${levels}`,
  max: () => 'MAX',
  dup: () => 'DUP',
};

export function RuneAltar({ category, status }: { category: RuneCategoryDef; status: CategoryStatus }) {
  const store = useStore();
  const game = useGame();
  const m = useMultipliers();
  const f = useFormat();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const { runePopups, bulkResults } = game.settings;

  const bulk = getBulkAmount(game, m);
  const cooldown = getOpenCooldownMs(game, m);
  const remaining = Math.max(0, game.runes.nextOpenAt - game.lastTick);
  const affordable = bigMin(bulk, floorBig(game.currencies.cash / category.cost));
  const canPay = canAfford(game, 'cash', category.cost);
  const autoUnlocked = isAutoOpenUnlocked(game);
  const autoOn = game.runes.autoOpen;
  const aura = getBulkAura(game);
  const nextMilestone = nextBulkMilestone(game);
  const levelBonus = getRuneLevelBonus(game);

  // Show each opening's results on the altar stage (manual and auto).
  useGameEvent((event) => {
    if (event.type !== 'runes' || event.summary.categoryId !== category.id) return;
    const { summary } = event;
    setBatch({ key: batchKey++, summary, items: revealItems(summary, bulkResults === 'individual'), quiet: !runePopups });
    const notable = summary.drops.filter((d) => RARITY_INFO[RUNE_BY_ID[d.runeId].rarity].tier >= 2);
    if (notable.length) {
      setFeed((list) => [...notable.map((d) => ({ key: batchKey++, runeId: d.runeId, count: d.count })), ...list].slice(0, 6));
    }
  });

  // Clear the stage when switching category.
  useEffect(() => setBatch(null), [category.id]);

  const open = useCallback(() => {
    const failure = store.openSelectedRunes();
    if (failure === 'funds') {
      playSfx('error');
      store.toast(`You need $${f.num(category.cost)} to open a ${category.name} rune`, 'error');
    } else if (!failure) {
      playSfx('open');
    }
  }, [store, f, category]);

  // Keyboard shortcut: E opens.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'e' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (status.unlocked) open();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, status.unlocked]);

  let autoNote = '';
  if (!autoUnlocked) autoNote = 'Unlock it in the Upgrade Tree (Rune Opening branch)';
  else if (autoOn && !status.unlocked) autoNote = 'Paused: this category is sealed';
  else if (autoOn && !canPay) autoNote = 'Waiting for Cash…';
  else if (autoOn) autoNote = 'Opening automatically';
  else autoNote = 'Opens this category for you while the game is open';

  const accent = { '--accent': category.color, '--accent-2': category.color2 } as CSSProperties;
  const animate = batch && !batch.quiet;
  const shown = batch ? batch.items.slice(0, batch.items.length > 6 ? 5 : 6) : [];
  const newCount = batch ? batch.summary.drops.filter((d) => d.isNew).length : 0;

  return (
    <Panel className="altar" title={`${category.name} Altar`} icon="rune" accent={category.color} accent2={category.color2}>
      <p className="muted small altar__desc">{category.description}</p>

      <div className={`altar__stage altar__stage--tier-${animate ? batch.summary.bestTier : 0} altar__stage--aura-${aura}`} style={accent}>
        <div className="altar__rings" />
        <div key={`core-${animate ? batch.key : 0}`} className={`altar__core ${animate ? 'altar__core--burst' : ''}`}>
          <span className="altar__glyph">{category.glyph}</span>
        </div>
        {animate && (
          <div key={`results-${batch.key}`} className="altar__results">
            {shown.map((item, i) => {
              const rune = RUNE_BY_ID[item.runeId];
              const info = RARITY_INFO[rune.rarity];
              const line = rune.stats[0];
              return (
                <div
                  key={item.key}
                  className={`reveal reveal--tier-${info.tier}`}
                  style={{ '--r': info.color, '--rg': info.glow, animationDelay: `${i * 70}ms` } as CSSProperties}
                  title={`${rune.name} (${info.label}) · Lv ${item.level}`}
                >
                  <RuneBadge glyph={rune.glyph} rarity={rune.rarity} size={44} />
                  <span className="reveal__text">
                    <span className="reveal__name">{rune.name}</span>
                    <span className="reveal__sub">
                      {info.label} · <span style={{ color: STAT_COLORS[line.stat] }}>{formatLineValue(f, line, statValueAt(line, item.level, levelBonus))} {STAT_INFO[line.stat].label}</span>
                    </span>
                  </span>
                  {item.count > 1n && <span className="reveal__count">x{f.count(item.count)}</span>}
                  <span className={`reveal__tag reveal__tag--${item.tag}`}>{TAG_TEXT[item.tag](item.levels)}</span>
                </div>
              );
            })}
            {batch.items.length > shown.length && <span className="muted small">+{batch.items.length - shown.length} more</span>}
          </div>
        )}
        {batch?.quiet && (
          <div className="altar__quiet">
            Opened <strong>{f.count(batch.summary.opened)}</strong> Rune{batch.summary.opened === 1n ? '' : 's'}
            {batch.summary.cloned > 0n && ` · +${f.count(batch.summary.cloned)} cloned`}
            {newCount > 0 && ` · ${newCount} new`}
          </div>
        )}
        {!batch && status.unlocked && <span className="altar__hint">Press Open (or E) to roll a rune</span>}
        {!status.unlocked && (
          <div className="altar__sealed">
            <Icon name="lock" size={28} />
            <strong>Sealed</strong>
            <span>{describeRequirement(status, f)}</span>
          </div>
        )}
      </div>

      {status.unlocked ? (
        <>
          <div className="altar__open">
            <Button variant="primary" size="lg" sound={null} onClick={open} disabled={remaining > 0 || !canPay} style={accent} className="altar__open-btn">
              Open {affordable > 1n ? `x${f.count(affordable)}` : ''}
            </Button>
            <div className="altar__price">
              <Icon name="cash" size={16} />${f.num(category.cost)} each
              {affordable > 1n && <span className="muted small"> · ${f.num(approxNumber(affordable) * category.cost)} total</span>}
            </div>
          </div>
          <ProgressBar value={1 - remaining / cooldown} color={category.color} color2={category.color2} height={6} instant />
        </>
      ) : (
        <div className="altar__requirement">
          <ProgressBar value={status.progress} color={category.color} color2={category.color2} label={describeProgress(status, f)} height={18} />
        </div>
      )}

      <div className="altar__auto">
        <div>
          <span className="altar__auto-label">
            Auto Open {!autoUnlocked && <Icon name="lock" size={12} />}
          </span>
          <span className="altar__auto-note">{autoNote}</span>
        </div>
        {autoUnlocked && <Toggle checked={autoOn} onChange={(v) => store.update((s) => setAutoOpen(s, v))} label="Auto Open" />}
      </div>

      <div className="altar__rates">
        <span className="chip" style={{ '--accent': '#facc15' } as CSSProperties}>
          Luck {f.mult(m.runeLuck.total)}
        </span>
        <span className="chip" style={{ '--accent': '#22d3ee' } as CSSProperties}>
          Speed {(cooldown / 1000).toFixed(2)}s
        </span>
        <span className="chip" style={{ '--accent': '#fb923c' } as CSSProperties} title={`Rune Bulk: ${bulk.toLocaleString('en-US')} per opening`}>
          Bulk {f.count(bulk)}
        </span>
        <span className="chip" style={{ '--accent': '#c084fc' } as CSSProperties}>
          XP {f.mult(m.runeXp.total)}
        </span>
      </div>
      {nextMilestone && (
        <ProgressBar
          value={Math.min(1, Math.log10(approxNumber(game.runes.bestBulk) + 1) / Math.log10(approxNumber(nextMilestone.at) + 1))}
          color="#fb923c"
          color2="#facc15"
          height={14}
          label={`Next Bulk Milestone: ${f.count(nextMilestone.at)} (best ${f.count(game.runes.bestBulk)})`}
        />
      )}

      {batch && (
        <div className="altar__last">
          <span className="altar__feed-title">
            Last opening · {f.count(batch.summary.opened)} Rune{batch.summary.opened === 1n ? '' : 's'} for ${f.num(batch.summary.cost)}
            {batch.summary.cloned > 0n && ` · +${f.count(batch.summary.cloned)} cloned`}
          </span>
          <ul className="altar__last-list">
            {batch.summary.drops.slice(0, 12).map((d) => {
              const rune = RUNE_BY_ID[d.runeId];
              const info = RARITY_INFO[rune.rarity];
              const tag = tagOf(d);
              return (
                <li key={d.runeId} style={{ color: info.color }}>
                  <RuneBadge glyph={rune.glyph} rarity={rune.rarity} size={20} />
                  <span className="altar__last-name">{rune.name}</span>
                  <span className="muted small">{info.label}</span>
                  <span className="altar__last-count">x{f.count(d.count)}</span>
                  <span className={`reveal__tag reveal__tag--${tag}`}>{TAG_TEXT[tag](d.levelsGained)}</span>
                </li>
              );
            })}
          </ul>
          {batch.summary.drops.length > 12 && <span className="muted small">+{batch.summary.drops.length - 12} more Runes</span>}
        </div>
      )}

      {feed.length > 0 && (
        <div className="altar__feed">
          <span className="altar__feed-title">Notable drops</span>
          {feed.map((item) => {
            const rune = RUNE_BY_ID[item.runeId];
            const info = RARITY_INFO[rune.rarity];
            return (
              <div key={item.key} className="altar__feed-item" style={{ color: info.color }}>
                <RuneBadge glyph={rune.glyph} rarity={rune.rarity} size={22} />
                <span>{rune.name}</span>
                <span className="muted small">{info.label}</span>
                {item.count > 1n && <span className="muted small">x{f.count(item.count)}</span>}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
