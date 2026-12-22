import { createServerFn } from '@tanstack/react-start'
import { authMiddleware } from './auth-middleware'
import {
  clearSessionCookie,
  getSession,
  isWhitelistedDiscordUser,
} from './session.server'

export const getSessionFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await getSession()
    if (!session) {
      return null
    }
    const allowed = await isWhitelistedDiscordUser(session.id)
    return allowed ? session : null
  },
)

export const logoutFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async () => {
    clearSessionCookie()
    return { ok: true }
  })
