import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import tsConfigPaths from 'vite-tsconfig-paths';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';

export default defineConfig({
  // Vite only exposes env vars prefixed 'VITE_' to import.meta.env by
  // default. LOCAL is deliberately unprefixed (set directly in .env.local,
  // never in Vercel/production env) — adding it here (alongside the
  // default 'VITE_') makes import.meta.env.LOCAL readable in client code
  // without renaming the variable the rest of the local-dev workflow uses.
  envPrefix: ['VITE_', 'LOCAL'],
  plugins: [
    tanstackStart({
      server: {
        entry: 'server',
      },
    }),
    react(),
    tailwindcss(),
    tsConfigPaths(),
  ],
  resolve: {
    dedupe: ['react', 'react-dom', '@tanstack/react-query', '@tanstack/query-core'],
  },
  server: {
    port: parseInt(process.env['PORT'] ?? '3000'),
    strictPort: false,
  },
});
