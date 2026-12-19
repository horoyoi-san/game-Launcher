import { rmSync } from 'node:fs'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

const excludeRemoteOnlyVideoCopies: Plugin = {
  name: 'exclude-remote-only-video-copies',
  apply: 'build',
  closeBundle() {
    rmSync(path.resolve(__dirname, 'dist', 'video'), { recursive: true, force: true })
  },
}

export default defineConfig({
  base: '/',
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2000,
  },
  define: {
    'process.env.CDN_URL': JSON.stringify('https://cdn.punklorde.org/asbres'),
  },
  plugins: [
    tanstackRouter({
      target: 'react',
      routesDirectory: 'src/routes',
      autoCodeSplitting: false,
    }),
    tailwindcss(),
    react(),
    excludeRemoteOnlyVideoCopies,
  ],
  resolve: {
    alias: {
      '@bindings': path.resolve(__dirname, 'bindings'),
      '@hsr': path.resolve(__dirname, 'src/pages/hsr-app'),
      '@': path.resolve(__dirname, 'src'),
      'next/dynamic': path.resolve(__dirname, 'src/pages/hsr-app/compat/dynamic.tsx'),
      'next/image': path.resolve(__dirname, 'src/pages/hsr-app/compat/nextImage.tsx'),
      'next/navigation': path.resolve(__dirname, 'src/pages/hsr-app/compat/navigation.tsx'),
      'next-intl': path.resolve(__dirname, 'src/pages/hsr-app/compat/nextIntl.tsx'),
    },
  },
})
