import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { criarApp } from './server/app.js';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'acto-react-api',
      configureServer(server) {
        const api = criarApp();
        server.httpServer?.once('close', api.fechar);
        server.middlewares.use((req, res, next) => {
          if (req.url === '/api' || req.url.startsWith('/api/')) return api(req, res);
          return next();
        });
      },
    },
  ],
});
