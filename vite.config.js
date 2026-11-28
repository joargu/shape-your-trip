import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build:single` makes one self-contained HTML file (handy for sharing a demo).
// In dev, /mcp is proxied to the Sixt MCP server so the browser never hits CORS rules.
export default defineConfig({
  plugins: process.env.SINGLE ? [react(), viteSingleFile()] : [react()],
  build: process.env.SINGLE ? { outDir: 'dist-single' } : {},
  server: {
    proxy: {
      '/mcp': {
        target: 'https://hackatum26-mcp-stage.goorange.sixt.com',
        changeOrigin: true,
        rewrite: () => '/customer/mcp',
      },
    },
  },
})
