import { Component, type ErrorInfo, type ReactNode } from 'react';
import { errorContext, logger } from '../lib/logger';

interface State {
  failed: boolean;
}

/** Catches render errors, logs them to the backend (défi D) and keeps the app usable. */
export class ErrorBoundary extends Component<{ children: ReactNode; name: string }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    logger.error('frontend.react', `Render error in ${this.props.name}`, {
      ...errorContext(error),
      componentStack: info.componentStack?.split('\n').slice(0, 6).join('\n'),
    });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="error-panel" role="alert">
        <h2>Bug temporel !</h2>
        <p>Une partie de l'interface a planté. L'erreur a été enregistrée pour l'équipe.</p>
        <button type="button" className="btn btn--primary" onClick={() => this.setState({ failed: false })}>
          Réessayer
        </button>
        <a className="btn" href="#/">
          Retour à l'accueil
        </a>
      </div>
    );
  }
}
