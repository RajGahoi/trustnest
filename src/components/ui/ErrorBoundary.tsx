import React from 'react';

interface State { failed: boolean }

/** Stops one broken page from blanking the whole app; shows a recoverable message instead. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode; resetKey?: string }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('[TrustNest] page crashed:', error);
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="min-h-[50vh] flex flex-col items-center justify-center gap-3 px-4 text-center">
        <h2 className="text-xl font-extrabold text-navy-900">Something went wrong on this page</h2>
        <p className="text-sm text-navy-700">Please go back or try again. The rest of the site is still working.</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => this.setState({ failed: false })} className="px-4 py-2 rounded-xl bg-navy-900 text-white text-xs font-bold cursor-pointer">Try again</button>
          <a href="#home" className="px-4 py-2 rounded-xl bg-cream-200 text-navy-900 text-xs font-bold">Go to home</a>
        </div>
      </div>
    );
  }
}
