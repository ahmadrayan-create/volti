import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

const rawDeployedUrl =
  process.env.VITE_VERCEL_URL ||
  process.env.VERCEL_URL ||
  process.env.APP_URL ||
  '';
const resolvedDeployedUrl = rawDeployedUrl
  ? rawDeployedUrl.startsWith('http://') || rawDeployedUrl.startsWith('https://')
    ? rawDeployedUrl
    : `https://${rawDeployedUrl}`
  : '';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    'import.meta.env.VITE_DEPLOYED_URL': JSON.stringify(resolvedDeployedUrl),
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  server: {
    hmr: false,
  },
});
