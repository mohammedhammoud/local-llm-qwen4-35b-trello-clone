import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const API_DEV_SERVER = 'http://localhost:4004';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: API_DEV_SERVER,
        changeOrigin: true,
      },
    },
  },
});