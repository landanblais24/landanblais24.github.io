import { useEffect, useMemo, useState } from 'react';
import { DIFFICULTIES, DIFFICULTY_BY_ID, type DifficultyId } from '../../config/expeditions';
import { TROOPS } from '../../config/troops';
import { useFormat, useGame, useStore } from '../../hooks/useGame';
import { canSendTroop, type SendFailure } from '../../systems/expeditions';
import { getTroopPower, ownsTroop } from '../../systems/troops';
import { playSfx } from '../../utils/audio';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { TroopCard } from './expeditionUi';

const FAILURES: Record<SendFailure, string> = {
  locked: 'That Expedition is still locked.',
  occupied: 'A troop is already on that Expedition.',
  troop: 'You do not have that troop.',
  inUse: 'That troop is already on another Expedition.',
  power: 'That troop is not strong enough.',
  slots: 'Every Expedition slot is in use. Buy Barracks in the Upgrade Tree for more.',
};

/** Separate picker opened from an empty Expedition slot. */
export function TroopPickerModal({ difficulty, onClose }: { difficulty: DifficultyId | null; onClose: () => void }) {
  const store = useStore();
  const game = useGame();
  const f = useFormat();
  const owned = TROOPS.filter((t) => ownsTroop(game, t.id));

  // Preselect the strongest troop that can go.
  const best = useMemo(() => {
    if (!difficulty) return null;
    return [...owned].sort((a, b) => getTroopPower(game, b.id) - getTroopPower(game, a.id)).find((t) => canSendTroop(game, difficulty, t.id) === null)?.id ?? null;
    // Only when the picker opens for a difficulty.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficulty]);
  const [selected, setSelected] = useState<string | null>(best);
  useEffect(() => setSelected(best), [best]);

  if (!difficulty) return null;
  const d = DIFFICULTY_BY_ID[difficulty];
  const runFor = (troopId: string) => DIFFICULTIES.find((x) => game.expeditions.runs[x.id]?.troopId === troopId);
  const failure = selected ? canSendTroop(game, difficulty, selected) : null;

  const send = () => {
    if (!selected) return;
    const reason = store.sendTroop(difficulty, selected);
    if (reason) {
      playSfx('error');
      store.toast(FAILURES[reason], 'error');
      return;
    }
    playSfx('reward');
    onClose();
  };

  return (
    <Modal
      open
      title={`Pick a troop · ${d.name}`}
      onClose={onClose}
      accent={d.color}
      accent2={d.color2}
      width={720}
      footer={
        <>
          <span className="muted small troop-picker__need">Needs {f.num(d.power)} Power</span>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button icon="compass" disabled={!selected || failure !== null} onClick={send} sound={null}>
            Send
          </Button>
        </>
      }
    >
      {owned.length === 0 ? (
        <p className="muted empty-note">You have no troops yet. Recruit one with Cash in the Barracks below the Expeditions.</p>
      ) : (
        <div className="troop-grid">
          {owned.map((t) => {
            const reason = canSendTroop(game, difficulty, t.id);
            const busy = runFor(t.id);
            const note = busy ? `In use: ${busy.name}` : reason === 'power' ? `Needs ${f.num(d.power)} Power` : undefined;
            const blocked = reason === 'inUse' || reason === 'power' || reason === 'troop';
            return (
              <TroopCard
                key={t.id}
                troopId={t.id}
                selected={selected === t.id}
                disabled={blocked}
                note={note}
                onClick={() => {
                  playSfx('click');
                  setSelected(t.id);
                }}
              />
            );
          })}
        </div>
      )}
      {failure === 'slots' && <p className="troop-picker__warn">{FAILURES.slots}</p>}
    </Modal>
  );
}
