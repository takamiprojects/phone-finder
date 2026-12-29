import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, '');
  const apiTarget = env.API_URL || env.VITE_API_URL || 'http://localhost:4000';
  let currencies = {};
  try {
    const configured = JSON.parse(env.CURRENCIES || '{}');
    currencies = Object.fromEntries(
      Object.entries(configured).filter(([code, rate]) => /^[A-Z]{3}$/.test(code) && code !== 'USD' && Number(rate) > 0)
        .map(([code, rate]) => [code, Number(rate)])
    );
  } catch {
    currencies = {};
  }

  return {
    plugins: [
      vue(),
      {
        name: 'client-runtime-config',
        configureServer(server) {
          server.middlewares.use((request, _response, next) => {
            if (!request.url) return next();
            const url = new URL(request.url, 'http://localhost');
            if (url.pathname === '/about' || url.pathname === '/privacy') {
              request.url = `${url.pathname}.html${url.search}`;
            }
            next();
          });
          server.middlewares.use('/config.js', (_request, response) => {
            response.setHeader('Content-Type', 'application/javascript');
            response.end(`window.API_URL="";window.CURRENCIES=${JSON.stringify(currencies)};`);
          });
        }
      }
    ],
    resolve: {
      alias: { '@': path.resolve(root, 'src') }
    },
    root,
    publicDir: path.resolve(root, 'public'),
    server: {
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true
        }
      }
    },
    build: {
      outDir: path.resolve(root, 'dist'),
      emptyOutDir: true,
      rollupOptions: {
        input: {
          main: path.resolve(root, 'index.html'),
          mobile: path.resolve(root, 'mobile.html')
        }
      }
    }
  };
});
