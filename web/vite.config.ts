import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    watch: {
      // 忽略编辑器/补丁工具在源码目录里留下的临时文件，避免 watch 报 EBUSY 崩溃
      ignored: [
        '**/node_modules/**',
        '**/.git/**',
        '**/*.tmp',
        '**/*.tmpdir/**',
        '**/.*.tmpdir/**',
      ],
    },
  },
  build: {
    sourcemap: false,
  },
})
