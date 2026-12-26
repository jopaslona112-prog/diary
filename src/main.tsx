import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#140e0b] text-[#f3ece2] px-6 text-center">
          <div className="max-w-sm">
            <h1 className="font-editorial text-2xl font-semibold">
              Не удалось загрузить сцену
            </h1>
            <p className="mt-2 text-sm text-[#bfb1a0]">
              Попробуйте обновить страницу, чтобы перезапустить 3D-дневник.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 h-9 px-4 rounded-xl bg-[#3a2a1e] hover:bg-[#4b3626] border border-[#d6b062]/50 text-xs font-medium text-[#fbf0db] transition-colors cursor-pointer"
            >
              Обновить страницу
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);
