import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Strips `type="module"` and `crossorigin` from built HTML so `docs/index.html` boots cleanly
 * BOTH when double-clicked directly over `file:///` AND when served over GitHub Pages `https://`.
 */
function fileProtocolHtmlPlugin(): Plugin {
  return {
    name: 'openanato-file-protocol-html',
    apply: 'build',
    transformIndexHtml(html) {
      return html
        .replace(/<script\s+type="module"\s+crossorigin\s+src="([^"]+)"><\/script>/g, '<script defer src="$1"></script>')
        .replace(/<script\s+type="module"\s+src="([^"]+)"><\/script>/g, '<script defer src="$1"></script>')
        .replace(/<link\s+rel="stylesheet"\s+crossorigin\s+href="([^"]+)">/g, '<link rel="stylesheet" href="$1">');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), fileProtocolHtmlPlugin()],
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
      },
    },
  },
  optimizeDeps: {
    include: ['three', 'three-mesh-bvh'],
  },
});
