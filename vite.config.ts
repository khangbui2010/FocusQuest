import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({command, mode}) => {
  const isDevRuntime = command === 'serve' || mode === 'development';
  if (!isDevRuntime) {
    process.env.NODE_ENV = 'production';
  }
  return {
    plugins: [react(), tailwindcss()],
    define: {
      '__FQ_ERA_ADVANCE_ENABLED__': JSON.stringify(process.env.VITE_ERA_ADVANCE === 'true'),
      ...(isDevRuntime
        ? {}
        : {
            'import.meta.env.DEV': 'false',
            'import.meta.env.PROD': 'true',
            'process.env.NODE_ENV': JSON.stringify('production'),
          }),
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    optimizeDeps: {
      entries: ['index.html'],
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      rollupOptions: {
        input: {
          popup: path.resolve(import.meta.dirname, 'index.html'),
          background: path.resolve(import.meta.dirname, 'src/background/index.ts'),
          blocked: path.resolve(import.meta.dirname, 'src/blocked/blocked.ts'),
          offscreen: path.resolve(import.meta.dirname, 'src/offscreen/offscreen.ts'),
        },
        output: {
          entryFileNames: (chunkInfo) => {
            if (chunkInfo.name === 'background') {
              return 'background.js';
            }
            if (chunkInfo.name === 'blocked') {
              return 'blocked.js';
            }
            if (chunkInfo.name === 'offscreen') {
              return 'offscreen.js';
            }
            return 'assets/[name]-[hash].js';
          },
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash].[ext]',
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
