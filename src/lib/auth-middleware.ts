import { createMiddleware } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { isSameHostRequest } from './auth'
import { getSession, isWhitelistedDiscordUser } from './session.server'

export const authMiddleware = createMiddleware({ type: 'function' }).server(
  async ({ next }) => {
    const request = getRequest()
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      if (!isSameHostRequest(request, process.env.PUBLIC_ORIGIN)) {
        throw new Error('Origin check failed')
      }
    }
    const session = await getSession()
    if (!session) {
      throw new Error('Unauthorized')
    }
    const allowed = await isWhitelistedDiscordUser(session.id)
    if (!allowed) {
      throw new Error('Forbidden')
    }
    return next({ context: { session } })
  },
)
