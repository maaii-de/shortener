import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
  accountId: 'd1f8705390511a1407c0d205ea263205',
  worker: {
    name: 'shortener',
    compatibilityDate: '2025-09-02',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: '@tanstack/react-start/server-entry',
    env: {
      DATABASE_URL: bindings.secret(),
      DISCORD_CLIENT_ID: bindings.secret(),
      DISCORD_CLIENT_SECRET: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
      DISCORD_ALLOWED_USER_IDS: bindings.secret(),
    },
    observability: {
      logs: {
        enabled: true,
        invocationLogs: true,
        persist: true,
      },
    },
  },
})
