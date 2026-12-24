import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // xfwd: repassa o endereço original (localhost:5173) para a trava anti-CSRF reconhecer o próprio site.
    proxy: { '/api': { target: 'http://localhost:3334', xfwd: true } },
  },
});
