import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { nativeProxyBackendPlugin } from './server/vitePlugin.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), nativeProxyBackendPlugin()],
  server: {
    fs: {
      // Vite's dev server can serve any project file by path; keep the private
      // producer tag reachable only through its API route. Setting `deny`
      // replaces Vite's defaults, so they're repeated here.
      deny: [
        '**/local-assets/**',
        '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
      ],
    },
  },
})
