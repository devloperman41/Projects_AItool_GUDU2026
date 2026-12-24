import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed && parsed.error) {
        readable = parsed.path
          ? `${parsed.error} (path: ${parsed.path})`
          : parsed.error;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Taskora boundary caught error:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F8FA] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#E6E7EE] rounded-2xl p-8">
            <div className="flex items-center gap-3 text-[#B91C1C] mb-4">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h1 className="text-lg font-semibold text-[#14161D]">Something went wrong</h1>
            </div>
            <p className="text-sm text-[#525766] leading-relaxed mb-6 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#14161D] rounded-lg hover:bg-[#262936] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Taskora
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
