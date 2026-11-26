import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  // API_PROXY_TARGET es SOLO del servidor de Vite: no empieza con VITE_,
  // por lo que nunca se expone al código del navegador.
  const env = loadEnv(mode, process.cwd(), 'API_')
  const target = env.API_PROXY_TARGET || process.env.API_PROXY_TARGET || 'http://127.0.0.1:8090'
  return {
    plugins: [vue()],
    base: '/movil/',
    server: {
      host: 'localhost',
      port: 5174,
      strictPort: true,
      proxy: {
        '/backend': {
          target,
          changeOrigin: true,
          rewrite: path => path.replace(/^\/backend/, '')
        }
      }
    }
  }
})
