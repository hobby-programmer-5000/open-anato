import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installFileProtocolBridge } from './utils/fileProtocolBridge';
import './index.css';
import App from './App';

// Enables direct double-click `file:///.../docs/index.html` offline loading (no-op on http/https)
installFileProtocolBridge();

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message = error instanceof Error ? error.message : String(error ?? 'Unknown error');
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown) {
    console.error('[OpenAnato] Uncaught UI error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-screen studio-viewport flex items-center justify-center p-6 text-slate-100">
          <div className="glass-panel max-w-md w-full rounded-2xl p-6 space-y-4 text-center shadow-2xl border border-rose-500/40">
            <h1 className="text-base font-bold text-rose-300">OpenAnato — Runtime Recovery</h1>
            <p className="text-xs text-slate-300 leading-relaxed break-words">
              {this.state.message || 'An unexpected rendering error occurred.'}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition"
              >
                Retry View
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3.5 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold transition"
              >
                Reload App
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>
);
