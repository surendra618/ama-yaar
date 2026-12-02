import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Local storefront proxies /admin to this app. Production is admin.amayaar.in at the domain root.
  const base =
    process.env.VITE_ADMIN_BASE ||
    env.VITE_ADMIN_BASE ||
    (mode === 'production' ? '/' : '/admin/');

  return {
    base,
    plugins: [react()],
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        react: path.resolve(__dirname, 'node_modules/react'),
        'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 5174,
      allowedHosts: true,
      proxy: {
        '/api': {
          target: 'http://localhost:5005',
          changeOrigin: true,
          timeout: 120000,
          proxyTimeout: 120000,
        },
        '/uploads': {
          target: 'http://localhost:5005',
          changeOrigin: true,
        },
        '/socket.io': {
          target: 'http://localhost:5005',
          changeOrigin: true,
          ws: true,
        },
      },
    },
  };
});
