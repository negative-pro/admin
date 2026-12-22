import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

const browserVariables = [
  'VITE_COCKPIT_MODE',
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
]

export default defineConfig(({ command, isPreview, mode }) => {
  const values = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), browserVariables)
  const define = Object.fromEntries(browserVariables.map(name => [
    `import.meta.env.${name}`, values[name] === undefined ? 'undefined' : JSON.stringify(values[name]),
  ]))

  return {
    base: './',
    envPrefix: [],
    define,
    publicDir: command === 'serve' && !isPreview ? 'public' : false,
    plugins: [react(), tailwind()],
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'firestore', test: /node_modules[\\/]@firebase[\\/]firestore[\\/]/, priority: 1 },
              { name: 'firebase', test: /node_modules[\\/](?:@firebase[\\/]|firebase[\\/])/ },
              { name: 'validation', test: /node_modules[\\/]zod[\\/]/ },
            ],
          },
        },
      },
    },
  }
})
