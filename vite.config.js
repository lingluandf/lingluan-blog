import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 本地可以指向独立测试服务，日常预览沿用线上 API。
const neuralProxy = {
  '/neural-api': {
    target: process.env.NEURAL_DEV_API || 'https://lingluandf.online',
    changeOrigin: true,
    secure: false,
  },
}

export default defineConfig({
  plugins: [react()],
  base: './',
  server: { proxy: neuralProxy },
  preview: { proxy: neuralProxy },
})
