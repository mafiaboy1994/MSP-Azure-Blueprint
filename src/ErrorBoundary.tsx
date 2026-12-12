import { Component } from 'react';
import type { ReactNode } from 'react';

export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <section className="panel recovery" aria-labelledby="page-title">
        <h1 id="page-title">This page couldn’t load</h1>
        <p>
          Try opening it again or choose another page from the workspace
          navigation.
        </p>
        <button type="button" onClick={() => this.setState({ failed: false })}>
          Try again
        </button>
      </section>
    );
  }
}
