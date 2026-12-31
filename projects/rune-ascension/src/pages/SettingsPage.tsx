import { useRef, useState, type ReactNode } from 'react';
import { NAV_BY_ID } from '../config/navigation';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { Segmented, Slider, Toggle } from '../components/ui/Controls';
import { Modal } from '../components/ui/Modal';
import { Panel } from '../components/ui/Panel';
import { useGame, useStore } from '../hooks/useGame';
import { encodeSave, SaveError, saveFileName } from '../systems/save';
import { updateSettings } from '../systems/settings';
import type { BulkResultsMode, NumberFormat, Settings } from '../systems/state';
import { playSfx } from '../utils/audio';
import { downloadText } from '../utils/download';
import { formatNumber, formatTimeAgo } from '../utils/format';

function Row({ label, hint, stack, children }: { label: string; hint?: string; stack?: boolean; children: ReactNode }) {
  return (
    <div className={`setting-row ${stack ? 'setting-row--stack' : ''}`}>
      <div className="setting-row__text">
        <span className="setting-row__label">{label}</span>
        {hint && <span className="setting-row__hint">{hint}</span>}
      </div>
      <div className="setting-row__control">{children}</div>
    </div>
  );
}

const FORMAT_OPTIONS: { value: NumberFormat; label: string }[] = [
  { value: 'suffix', label: 'Suffix' },
  { value: 'scientific', label: 'Scientific' },
  { value: 'engineering', label: 'Engineering' },
  { value: 'full', label: 'Full' },
];

const RESULT_OPTIONS: { value: BulkResultsMode; label: string }[] = [
  { value: 'combined', label: 'Combined' },
  { value: 'individual', label: 'Individual' },
];

const PREVIEW_VALUES: (number | bigint)[] = [12_345, 6.78e9, 27_354_926_783_472_816_789n];

type Pending = { kind: 'import'; text: string } | { kind: 'reset' } | null;

export function SettingsPage() {
  const store = useStore();
  const game = useGame();
  const settings = game.settings;
  const fileInput = useRef<HTMLInputElement>(null);
  const [pasted, setPasted] = useState('');
  const [pending, setPending] = useState<Pending>(null);

  const set = (patch: Partial<Settings>) => store.update((s) => updateSettings(s, patch));

  const exportFile = () => {
    store.save();
    downloadText(saveFileName(), encodeSave(store.state));
    store.toast('Save file downloaded', 'success');
  };

  const copySave = async () => {
    store.save();
    try {
      await navigator.clipboard.writeText(encodeSave(store.state));
      store.toast('Save copied to clipboard', 'success');
    } catch {
      store.toast('Clipboard access was blocked by the browser', 'error');
    }
  };

  const chooseFile = async (file: File | undefined) => {
    if (!file) return;
    setPending({ kind: 'import', text: await file.text() });
    if (fileInput.current) fileInput.current.value = '';
  };

  const confirmPending = () => {
    if (!pending) return;
    if (pending.kind === 'reset') {
      store.reset();
      store.toast('Progress reset. A fresh start!', 'info');
    } else {
      try {
        store.importSave(pending.text);
        setPasted('');
        store.toast('Save imported', 'success');
      } catch (error) {
        store.toast(error instanceof SaveError ? error.message : 'That save could not be imported', 'error');
      }
    }
    setPending(null);
  };

  return (
    <div className="page">
      <PageHeader item={NAV_BY_ID.settings} />

      <div className="settings-grid">
        <Panel title="Sound" icon="volume" accent="#7dd3fc" accent2="#818cf8">
          <Row label="Mute all" hint="Silences every sound effect and the music.">
            <Toggle checked={settings.muted} onChange={(v) => set({ muted: v })} label="Mute all" />
          </Row>
          <Row label="Master volume">
            <Slider value={settings.masterVolume} onChange={(v) => set({ masterVolume: v })} label="Master volume" disabled={settings.muted} />
          </Row>
          <Row label="Effects volume">
            <Slider value={settings.sfxVolume} onChange={(v) => set({ sfxVolume: v })} label="Effects volume" disabled={settings.muted} />
          </Row>
          <Row label="Music volume" hint="A calm generated soundtrack. Slide to 0 to turn it off.">
            <Slider value={settings.musicVolume} onChange={(v) => set({ musicVolume: v })} label="Music volume" disabled={settings.muted} />
          </Row>
          <Row label="Interface sounds" hint="Clicks and menu sounds. Reward sounds always play.">
            <Toggle checked={settings.uiSounds} onChange={(v) => set({ uiSounds: v })} label="Interface sounds" />
          </Row>
          <Row label="Test sound">
            <Button variant="ghost" size="sm" icon="volume" sound={null} onClick={() => playSfx('reward')}>
              Play
            </Button>
          </Row>
        </Panel>

        <Panel title="Display" icon="sparkle" accent="#c084fc" accent2="#f472b6">
          <Row stack label="Number format" hint={PREVIEW_VALUES.map((v) => formatNumber(v, settings.numberFormat)).join('   ·   ')}>
            <Segmented label="Number format" value={settings.numberFormat} options={FORMAT_OPTIONS} onChange={(v) => set({ numberFormat: v })} />
          </Row>
          <Row label="Reduced motion" hint="Turns off floating glyphs, pulses and large animations.">
            <Toggle checked={settings.reducedMotion} onChange={(v) => set({ reducedMotion: v })} label="Reduced motion" />
          </Row>
          <Row label="Floating reward text" hint="Shows +Gems pop-ups when payouts arrive.">
            <Toggle checked={settings.floatingText} onChange={(v) => set({ floatingText: v })} label="Floating reward text" />
          </Row>
          <Row
            label="Show Rune Reward Popups"
            hint="The reveal animation, rare-drop banner and discovery toasts after opening Runes. Off: the altar just lists the results; every reward, XP level and multiplier still applies."
          >
            <Toggle checked={settings.runePopups} onChange={(v) => set({ runePopups: v })} label="Show Rune Reward Popups" />
          </Row>
          <Row
            stack
            label="Bulk opening results"
            hint="Combined: one line per Rune with its count (recommended). Individual: every copy shown separately for openings of up to 10 Runes; bigger openings are always combined."
          >
            <Segmented label="Bulk opening results" value={settings.bulkResults} options={RESULT_OPTIONS} onChange={(v) => set({ bulkResults: v })} />
          </Row>
        </Panel>

        <Panel className="settings-grid__wide" title="Save Data" icon="save" accent="#4ade80" accent2="#38bdf8">
          <Row
            label="Save now"
            hint={`Autosaves every 15s and when you leave. Last save: ${game.lastSaved ? formatTimeAgo(game.lastTick - game.lastSaved) : 'never'}.`}
          >
            <Button
              variant="cash"
              size="sm"
              icon="save"
              onClick={() => {
                if (store.save()) store.toast('Game saved', 'success');
                else store.toast('Could not save: browser storage is unavailable', 'error');
              }}
            >
              Save
            </Button>
          </Row>
          <Row label="Export save" hint="Download a backup file or copy the save string.">
            <div className="btn-row">
              <Button variant="primary" size="sm" icon="download" onClick={exportFile}>
                Download
              </Button>
              <Button variant="ghost" size="sm" icon="copy" onClick={copySave}>
                Copy
              </Button>
            </div>
          </Row>
          <Row label="Import from file" hint="Restore a save file you downloaded earlier.">
            <input
              ref={fileInput}
              type="file"
              accept=".txt,.json,text/plain,application/json"
              hidden
              onChange={(e) => void chooseFile(e.target.files?.[0])}
            />
            <Button variant="ghost" size="sm" icon="upload" onClick={() => fileInput.current?.click()}>
              Choose file
            </Button>
          </Row>
          <div className="setting-paste">
            <textarea
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder="…or paste a save string here (starts with RUNEASC1:)"
              spellCheck={false}
              rows={3}
            />
            <Button variant="ghost" size="sm" icon="upload" disabled={!pasted.trim()} onClick={() => setPending({ kind: 'import', text: pasted })}>
              Import pasted save
            </Button>
          </div>
          <Row label="Reset progress" hint="Deletes all progress on this browser. Settings are kept.">
            <Button variant="danger" size="sm" icon="trash" onClick={() => setPending({ kind: 'reset' })}>
              Reset
            </Button>
          </Row>
        </Panel>
      </div>

      <Modal
        open={pending !== null}
        onClose={() => setPending(null)}
        title={pending?.kind === 'reset' ? 'Reset all progress?' : 'Import this save?'}
        accent={pending?.kind === 'reset' ? '#f43f5e' : '#38bdf8'}
        accent2={pending?.kind === 'reset' ? '#fb923c' : '#c084fc'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button variant={pending?.kind === 'reset' ? 'danger' : 'primary'} onClick={confirmPending}>
              {pending?.kind === 'reset' ? 'Reset everything' : 'Import'}
            </Button>
          </>
        }
      >
        <p className="muted">
          {pending?.kind === 'reset'
            ? 'Your Cash, Gems, Rebirths and every other bit of progress on this browser will be erased. This cannot be undone unless you exported a save.'
            : 'Your current progress will be replaced by the imported save. Export your current save first if you want to keep it.'}
        </p>
      </Modal>
    </div>
  );
}
