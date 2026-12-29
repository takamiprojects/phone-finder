import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, resolve(__dirname), '');
  const apiTarget = env.API_URL || 'http://localhost:4000';

  return {
    plugins: [
      vue(),
      {
        name: 'admin-runtime-config',
        configureServer(server) {
          server.middlewares.use('/config.js', (_request, response) => {
            response.setHeader('Content-Type', 'application/javascript');
            response.end(`window.API_URL=${JSON.stringify(apiTarget)};`);
          });
          server.middlewares.use('/vendor/axios.min.js', (_request, response) => {
            response.setHeader('Content-Type', 'application/javascript');
            response.end(readFileSync(resolve(__dirname, 'node_modules/axios/dist/axios.min.js')));
          });
        }
      }
    ],
    resolve: {
      alias: { '@': resolve(__dirname, 'src') }
    },
    publicDir: resolve(__dirname, 'public'),
    server: {
      port: 3001,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true
        }
      }
    },
    build: {
      outDir: resolve(__dirname, 'dist'),
      emptyOutDir: true
    }
  };
});
