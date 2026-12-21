import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Terjadi kesalahan pada aplikasi.' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] p-6">
          <div className="max-w-md rounded-xl border border-[#CFD8DC] bg-white p-6 text-center shadow-sm">
            <h2 className="text-lg font-semibold text-[#263238]">Terjadi Kendala Tampilan</h2>
            <p className="mt-2 text-sm text-[#546E7A] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-[#546E7A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#37474F]"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
