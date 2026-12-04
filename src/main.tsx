import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: string | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(err: unknown) {
    return { error: err instanceof Error ? `${err.message}\n${err.stack || ''}` : String(err) };
  }
  render() {
    if (this.state.error) {
      return (
        <pre style={{ background: '#111827', color: '#fca5a5', padding: 16, whiteSpace: 'pre-wrap', fontSize: 13 }}>
          {this.state.error}
        </pre>
      );
    }
    return this.props.children;
  }
}

window.addEventListener('error', (event) => {
  const root = document.getElementById('root');
  if (root && !root.textContent?.trim()) {
    root.innerHTML = `<pre style="background:#111827;color:#fca5a5;padding:16px;white-space:pre-wrap;font-size:13px;">Window error: ${event.message}</pre>`;
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
