import { Component, type ErrorInfo, type ReactNode } from 'react';
import { SAVE_CONFIG } from '../../config/economy';
import { downloadText } from '../../utils/download';

interface State {
  error: Error | null;
}

/**
 * Last line of defence: if the interface crashes, show a recovery screen
 * instead of a blank page, and let the player rescue their save.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Rune Ascension crashed', error, info.componentStack);
  }

  private downloadSave = () => {
    const raw = localStorage.getItem(SAVE_CONFIG.storageKey);
    if (raw) downloadText('rune-ascension-rescue-save.json', raw);
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <div className="crash__card panel">
          <h1>Something broke</h1>
          <p className="muted">The game hit an unexpected error. Your progress is saved in this browser.</p>
          <pre>{this.state.error.message}</pre>
          <div className="btn-row">
            <button type="button" className="btn btn--md btn--primary" onClick={() => window.location.reload()}>
              <span>Reload game</span>
            </button>
            <button type="button" className="btn btn--md btn--ghost" onClick={this.downloadSave}>
              <span>Download save</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
