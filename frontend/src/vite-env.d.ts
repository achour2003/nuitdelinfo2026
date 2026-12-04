/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the backend. Empty = same origin (Vite proxy in dev). */
  readonly VITE_API_BASE?: string;
}
