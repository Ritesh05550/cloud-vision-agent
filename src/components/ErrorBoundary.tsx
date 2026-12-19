import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI ErrorBoundary caught an error:', error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF7F2] text-[#231F1D] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl border border-[#E3DACB] bg-[#FFFFFF] p-6 text-center space-y-4 shadow-sm">
            <h1 className="font-display text-xl font-bold text-[#1E4D3B]">
              Cloud Vision Agent
            </h1>
            <p className="text-sm text-[#4E4742]">
              Something unexpected interrupted the view. Click below to restore the gallery safely.
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 py-2 px-4 text-sm font-semibold rounded-lg bg-[#A62626] hover:bg-[#8D1E1E] text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Restore App</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
