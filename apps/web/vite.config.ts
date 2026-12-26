import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
  // Same origin as in production, so the session cookie works without CORS.
  server: { port: 5175, strictPort: true, proxy: { '/api': 'http://localhost:3000' } },
});
