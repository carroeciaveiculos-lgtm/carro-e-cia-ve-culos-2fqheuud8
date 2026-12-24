/* Vite config for building the frontend react app: https://vite.dev/config/ */
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
// @ts-expect-error - uidPlugin is a custom plugin
import uidPlugin from './vite-plugin-react-uid'
import { FRASES } from './src/lib/frases-marca'
import { SEO_PAGINAS } from './src/lib/seo-paginas'

// Preenche no index.html o título, a descrição e a capa da página inicial (24/12/2026).
const textosDoIndexHtml = {
  name: 'textos-do-index-html',
  transformIndexHtml: {
    order: 'pre' as const,
    handler: (html: string) =>
      html
        .replaceAll('%TITULO_INICIO%', SEO_PAGINAS['/'].title)
        .replaceAll('%DESCRICAO_INICIO%', SEO_PAGINAS['/'].description)
        .replaceAll('%CAPA_GRANDE%', FRASES.consignacao.capaGrande)
        .replaceAll('%CAPA_CELULAR%', FRASES.consignacao.capaCelular),
  },
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: '::',
    port: 8080,
  },
  build: {
    outDir: mode === 'development' ? 'dev-dist' : 'dist',
    minify: mode !== 'development',
    sourcemap: mode === 'development',
    rolldownOptions: {
      onwarn(warning, warn) {
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE') {
          return
        }
        warn(warning)
      },
    },
  },
  plugins: [mode === 'development' ? uidPlugin() : undefined, react(), textosDoIndexHtml].filter(Boolean),
  define: {
    'process.env.NODE_ENV': JSON.stringify(mode ?? process.env.NODE_ENV ?? 'production'),
  },
  resolve: {
    alias: [
      {
        find: '@',
        replacement: path.resolve(__dirname, './src'),
      },
      {
        find: /zod\/v4\/core/,
        replacement: path.resolve(__dirname, 'node_modules', 'zod', 'v4', 'core'),
      }
    ],
  },
}))