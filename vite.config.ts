import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import type { PluginOption } from 'vite'
import { readFileSync } from 'node:fs'
import { ConfigurationError, configureDevelopmentDns, validateServerEnvironment } from './api/admin/_serverConfig.mjs'

const deployment = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'));
const previewHeaders: Record<string, string> = Object.fromEntries(deployment.headers[0].headers
  .filter((header: { key: string }) => header.key !== 'Strict-Transport-Security')
  .map((header: { key: string; value: string }) => [header.key, header.value]));
const developmentHeaders = Object.fromEntries(Object.entries(previewHeaders).filter(([key]) => key !== 'Content-Security-Policy'));

function apiMiddlewarePlugin(): PluginOption {
  return {
    name: 'api-middleware-plugin',
    configureServer(server) {
      // This hook only runs for Vite's local development server. Never load
      // development .env files when the process identifies as production.
      if (process.env.NODE_ENV === 'production') throw new Error('The local API server cannot run with NODE_ENV=production.');
      const env = loadEnv('development', process.cwd(), '');
      if (env.NODE_ENV !== 'development' || env.PORTFOLIO_ENV !== 'development') throw new Error('Local development requires NODE_ENV=development and PORTFOLIO_ENV=development.');
      Object.assign(process.env, env);
      try {
        const { config } = validateServerEnvironment();
        configureDevelopmentDns(config);
      }
      catch (error) {
        // npm run dev already fails its preflight. Direct Vite invocations still
        // validate at startup and keep database endpoints closed with JSON 503.
        server.config.logger.error(error instanceof ConfigurationError ? `[${error.code}] ${error.message}` : 'Server environment validation failed.');
      }

      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) {
          return next();
        }

        try {
          const url = new URL(req.url, `http://${req.headers.host}`);
          const pathname = url.pathname;

          let handlerModule;
          if (pathname === '/api/portfolio') {
            handlerModule = await server.ssrLoadModule('/api/portfolio.ts');
          } else if (pathname === '/api/send-email' || pathname === '/api/contact') {
            handlerModule = await server.ssrLoadModule('/api/send-email.ts');
          } else if (pathname.startsWith('/api/admin/')) {
            const route = pathname.replace('/api/admin/', '');
            if (route === 'login') {
              handlerModule = await server.ssrLoadModule('/api/admin/login.ts');
            } else if (route === 'session') {
              handlerModule = await server.ssrLoadModule('/api/admin/session.ts');
            } else if (route === 'logout') {
              handlerModule = await server.ssrLoadModule('/api/admin/logout.ts');
            } else if (route === 'data') {
              handlerModule = await server.ssrLoadModule('/api/admin/data.ts');
            }
          }

          if (handlerModule && handlerModule.default) {
            await handlerModule.default(req, res);
            return;
          }
        } catch {
          console.error('API middleware could not complete the request.');
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Internal Server Error' }));
          return;
        }

        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: false, error: 'API route not found' }));
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), apiMiddlewarePlugin()],
  server: { host: '127.0.0.1', headers: developmentHeaders },
  preview: { host: '127.0.0.1', headers: previewHeaders },
  build: { sourcemap: false },
})

