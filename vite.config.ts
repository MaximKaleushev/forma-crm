import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      deny: ['.env', '.env.*', '**/*.pem', '**/*.key', '**/.git/**', '**/.data/**', '**/server/**'],
    },
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'charts', test: /node_modules\/(recharts|d3-|victory-|es-toolkit)/ },
            { name: 'react', test: /node_modules\/(react-dom|react-router|react\b)/ },
          ],
        },
      },
    },
  },
})
