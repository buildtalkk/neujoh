import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
export default defineConfig(({mode}) => {
  const env = {...loadEnv(mode, '.', 'VITE_'), ...process.env}
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (key && !/^sb_publishable_[\w-]+$/.test(key)) {
    throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY에는 Publishable Key만 설정하세요.')
  }
  if (env.VITE_SUPABASE_URL) {
    const url = new URL(env.VITE_SUPABASE_URL)
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/' || (mode === 'production' && url.protocol !== 'https:')) {
      throw new Error('VITE_SUPABASE_URL에는 프로젝트 HTTPS 주소만 설정하세요.')
    }
  }
  return {base: env.VITE_BASE_PATH || '/', plugins: [react(), tailwind()]}
})
