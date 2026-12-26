import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Values the app is built with when neither the shell nor a local .env sets
 * them. .env is not committed (see .env.example), so a fresh clone builds the
 * same app as before: the mock API is bundled because there is no real
 * backend yet. VITE_USE_MOCK_API=false in the shell or in .env still wins.
 */
export const ENV_DEFAULTS: Record<string, string> = {
  VITE_USE_MOCK_API: 'true',
};

// Runs in the config hook, before Vite loads the env files, so a default set
// here is picked up exactly like a value from .env.
function envDefaults(defaults: Record<string, string>): Plugin {
  return {
    name: 'reservation:env-defaults',
    config(config, { mode }) {
      const env = loadEnv(
        mode,
        config.envDir ?? config.root ?? process.cwd(),
        'VITE_'
      );
      for (const [key, value] of Object.entries(defaults)) {
        if (env[key] === undefined) process.env[key] = value;
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [envDefaults(ENV_DEFAULTS), react()],
});
