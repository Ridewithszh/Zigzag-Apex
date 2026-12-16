import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="h-[100dvh] w-full flex items-center justify-center bg-[#0B1018] text-[#F4F1EA] p-6">
          <div className="max-w-md w-full bg-[#131C2B] border border-slate-700/60 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-amber-400">
              Connection Interrupted
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Something went wrong while syncing your game session. Reloading will restore your local progress.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
