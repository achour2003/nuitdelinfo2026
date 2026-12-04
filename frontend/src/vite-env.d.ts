/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the backend API. Default '/api' (Vite proxy in dev, Caddy in prod). */
  readonly VITE_API_BASE?: string;
}
