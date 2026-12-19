import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

function injectExtensionKeyPlugin(rootDir: string) {
  return {
    name: 'fq-inject-extension-key',
    closeBundle() {
      const distManifestPath = path.resolve(rootDir, 'dist', 'manifest.json');
      if (!fs.existsSync(distManifestPath)) return;

      const envKey = process.env.FQ_EXTENSION_KEY?.trim() ?? '';
      const pubFilePath = path.resolve(rootDir, 'public', 'extension-key.pub');
      const fileKey = fs.existsSync(pubFilePath)
        ? fs.readFileSync(pubFilePath, 'utf8').trim()
        : '';
      const publicKey = envKey || fileKey;
      if (!publicKey) return;

      const manifest = JSON.parse(fs.readFileSync(distManifestPath, 'utf8')) as Record<string, unknown>;
      manifest.key = publicKey.replace(/\s+/g, '');
      fs.writeFileSync(distManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    },
  };
}

export default defineConfig(({command, mode}) => {
  const isDevRuntime = command === 'serve' || mode === 'development';
  if (!isDevRuntime) {
    process.env.NODE_ENV = 'production';
  }
  return {
    plugins: [react(), tailwindcss(), injectExtensionKeyPlugin(import.meta.dirname)],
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
      entries: ['index.html', 'backup.html'],
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      rollupOptions: {
        input: {
          popup: path.resolve(import.meta.dirname, 'index.html'),
          backup: path.resolve(import.meta.dirname, 'backup.html'),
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
