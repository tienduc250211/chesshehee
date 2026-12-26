import { Component, type ErrorInfo, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('chesshehee:', error, info);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="club">
      <main className="page">
        <section className="community" role="alert">
          <h1>Trang gặp lỗi</h1>
          <p>Thử tải lại chesshehee.</p>
          <button className="play" onClick={() => window.location.reload()}>Tải lại trang</button>
        </section>
      </main>
    </div>;
  }
}
