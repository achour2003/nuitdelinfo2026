import { useEffect } from 'react';
import { apiBase } from '../lib/api';

/**
 * Défi D: `/admin/logs` (and `#/admin/logs`) open Chronoscope, the incident console.
 * The backend serves it under the API prefix, next to the data it reads, so there is
 * one console, not two: this page only hands the admin over to it.
 */
export function adminConsoleUrl(base: string = apiBase()): string {
  return `${base}/admin/logs`;
}

interface Props {
  /** How to leave the game for the console; replaced in tests. */
  open?: (url: string) => void;
}

export function AdminLogsPage({ open = (url) => window.location.replace(url) }: Props) {
  const url = adminConsoleUrl();
  useEffect(() => {
    open(url);
  }, [open, url]);
  return (
    <main id="main" tabIndex={-1} className="doc-page">
      <h1>Console des incidents</h1>
      <p role="status">
        Ouverture de Chronoscope… Si rien ne se passe, <a href={url}>ouvrir la console</a>.
      </p>
    </main>
  );
}
