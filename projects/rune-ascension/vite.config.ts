import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: false,
    // The project lives in a OneDrive folder, where file-change events are sometimes missed.
    // Polling keeps hot reload reliable during development (no effect on production builds).
    watch: { usePolling: true, interval: 250 },
  },
  test: { environment: 'node' },
});
