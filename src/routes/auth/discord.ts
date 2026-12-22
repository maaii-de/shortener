import { createFileRoute } from '@tanstack/react-router'
import {
  buildDiscordAuthorizeUrl,
  createPkceChallenge,
  randomToken,
  resolveRequestOrigin,
} from '#/lib/auth'
import { getDiscordConfig, setOAuthStateCookie } from '#/lib/session.server'

export const Route = createFileRoute('/auth/discord')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = resolveRequestOrigin(request, process.env.PUBLIC_ORIGIN)
        const config = getDiscordConfig(origin)
        if (!config) {
          return new Response(null, {
            status: 302,
            headers: {
              Location: '/login?error=config',
              'Cache-Control': 'no-store',
            },
          })
        }

        const state = randomToken(32)
        const verifier = randomToken(32)
        const challenge = await createPkceChallenge(verifier)

        await setOAuthStateCookie({
          state,
          verifier,
          exp: Math.floor(Date.now() / 1000) + 600,
        })

        return new Response(null, {
          status: 302,
          headers: {
            Location: buildDiscordAuthorizeUrl({
              clientId: config.clientId,
              redirectUri: config.redirectUri,
              state,
              challenge,
            }),
            'Cache-Control': 'no-store',
          },
        })
      },
    },
  },
})
