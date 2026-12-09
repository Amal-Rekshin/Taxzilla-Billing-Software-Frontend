import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { visualizer } from 'rollup-plugin-visualizer'

// Bypass proxy for browser HTML navigation requests so SPA history routing works on page reload
const createSpaProxy = (target) => (options = {}) => ({
  target,
  changeOrigin: true,
  bypass: (req) => {
    // Never bypass download endpoints - let them hit backend directly
    if (req.url && req.url.includes('/download')) {
      return null;
    }
    // If request accepts HTML (direct page navigation / browser reload), serve index.html
    if (req.headers.accept && req.headers.accept.includes('text/html')) {
      return '/index.html';
    }
  },
  configure: (proxy) => {
    proxy.on('error', (err, req, res) => {
      // Prevent Vite console flooding from repeated ECONNREFUSED when backend is down
      if (res && !res.headersSent) {
        res.writeHead(503, {
          'Content-Type': 'application/json',
          'X-Backend-Status': 'UNAVAILABLE',
        });
        res.end(
          JSON.stringify({
            error: 'BACKEND_UNAVAILABLE',
            message: `Spring Boot backend is currently unreachable on ${target}`,
            status: 503,
          })
        );
      }
    });
  },
  ...options,
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const devBackendTarget =
    env.VITE_BACKEND_URL ||
    env.VITE_API_BASE_URL ||
    env.BASE_URL ||
    (env.VITE_BACKEND_PORT ? `http://127.0.0.1:${env.VITE_BACKEND_PORT}` : 'http://127.0.0.1:8080');
  const spaProxy = createSpaProxy(devBackendTarget);

  const isProfilerBuild = env.VITE_REACT_PROFILER === 'true';

  return {
  resolve: {
    dedupe: ['react', 'react-dom'],
    ...(isProfilerBuild ? { alias: { 'react-dom/client': 'react-dom/profiling' } } : {}),
  },
  optimizeDeps: {
    // Pre-bundle core and lazily imported runtime libraries upfront so dev navigation never triggers mid-session 504 Outdated Optimize Dep reloads.
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'react-router-dom',
      'lucide-react',
      '@tanstack/react-query',
      'axios',
      'zustand',
      'recharts',
      'xlsx',
      'jsbarcode',
      'qrcode',
      'qrcode.react',
      'react-markdown',
      'jspdf',
      'jspdf-autotable',
      '@codemirror/lang-json',
      '@uiw/react-codemirror',
      '@dnd-kit/core',
      '@dnd-kit/sortable',
      '@dnd-kit/utilities',
    ],
  },
  plugins: [
    react(),
    tailwindcss(),
    visualizer({
      filename: 'stats.html',
      gzipSize: true,
      emitFile: false,
    }),
  ],
  build: {
    // Target modern browsers — smaller, faster output
    target: 'es2020',
    // Increase chunk size warning threshold
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // Fine-grained manual chunks so the initial page load only downloads what it needs
        manualChunks(id) {
          // Heavy on-demand libraries (recharts, CodeMirror, xlsx, jsbarcode, react-markdown) are NOT grouped here: a
          // manual group also captures the library's dependencies, so helpers the main app shares with them (store and
          // interop code) landed in those chunks and the entry preloaded all of CodeMirror and recharts (~250 KB gzip)
          // on every page, the login page included. Left to the default splitting they become shared chunks that load
          // only with the lazy views that import them.

          // React core — always needed, tiny, good for caching
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) return 'react-vendor';

          // Router
          if (id.includes('node_modules/react-router')) return 'router';

          // TanStack Query (first load). Virtual is left ungrouped: only lazy list/report views use it (item 12).
          if (id.includes('node_modules/@tanstack/react-query') || id.includes('node_modules/@tanstack/query-core')) return 'tanstack';

          // Forms & Validation
          if (id.includes('node_modules/react-hook-form') || id.includes('node_modules/zod') || id.includes('node_modules/@hookform')) return 'forms';

          // State & Network
          if (id.includes('node_modules/axios') || id.includes('node_modules/zustand')) return 'state-network';

          // Icon libraries (lucide / react-icons) are NOT grouped: an 'icons' group put every icon used by any lazy view
          // on the first load (84 KB). Ungrouped, each icon ships with the views that use it (first load −13 KB gzip).
        },
      },
    },
  },
  server: {
    port: Number(env.VITE_DEV_PORT) || 5173,
    headers: {
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
    },
    // Warm up frequently visited routes so they are pre-compiled on dev server start
    warmup: {
      clientFiles: [
        './src/App.jsx',
        './src/context/AuthContext.jsx',
        './src/services/api.js',
        './src/features/dashboard/components/DashboardPage.jsx',
        './src/components/Sidebar.jsx',
        './src/components/common/TopNavbar.jsx',
        './src/features/sharedReports/SharedReportsPortal.jsx',
      ],
    },
    hmr: {
      overlay: false,
      path: '/@vite/client-ws',
    },
    proxy: {
      '/api': spaProxy(),
      '/actuator': spaProxy(),
      '/auth': spaProxy(),
      '/businesses': spaProxy(),
      '/parties': spaProxy(),
      '/states': spaProxy(),
      '/items': spaProxy(),
      '/sales': spaProxy(),
      '/purchases': spaProxy(),
      '/payments': spaProxy(),
      '/expenses': spaProxy(),
      '/expense-categories': spaProxy(),
      '/accounts': spaProxy(),
      '/reports': spaProxy(),
      '/profit-and-loss': spaProxy(),
      '/profit-loss': spaProxy(),
      '/users': spaProxy(),
      '/godowns': spaProxy(),
      '/swagger-ui': {
        target: devBackendTarget,
        changeOrigin: true,
      },
      '/api-docs': {
        target: devBackendTarget,
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    // Playwright specs live in e2e/ and run with `npm run test:e2e`, not in vitest
    exclude: ['**/node_modules/**', '**/dist/**', 'e2e/**'],
    // Same results on every machine: a developer's local .env must not change what the tests see.
    env: {
      VITE_API_BASE_URL: '',
      VITE_SHARED_REPORTS_API_BASE_URL: env.VITE_SHARED_REPORTS_API_BASE_URL,
      VITE_FRONTEND_URL: '',
      VITE_DEVELOPER_EMAIL: '',
      VITE_OWNER_EMAIL: '',
      VITE_SUPERADMIN_EMAIL: '',
      VITE_ADMIN_EMAIL: '',
      VITE_STAFF_EMAIL: '',
    },
  },
};
});
