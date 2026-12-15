/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" bundles and starts the Mirage mock API in production builds. */
  readonly VITE_USE_MOCK_API?: string;
}
