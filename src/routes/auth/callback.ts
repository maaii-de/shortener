import { createFileRoute } from '@tanstack/react-router'
import { getDiscordAvatarUrl, resolveRequestOrigin } from '#/lib/auth'
import {
  consumeOAuthStateCookie,
  getDiscordConfig,
  isWhitelistedDiscordUser,
  setSessionCookie,
} from '#/lib/session.server'

interface DiscordTokenResponse {
  access_token?: string
}

interface DiscordUserResponse {
  id?: string
  username?: string
  global_name?: string | null
  avatar?: string | null
}

export const Route = createFileRoute('/auth/callback')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const origin = resolveRequestOrigin(request, process.env.PUBLIC_ORIGIN)
        const fail = (errorCode: string) =>
          new Response(null, {
            status: 302,
            headers: {
              Location: `/login?error=${errorCode}`,
              'Cache-Control': 'no-store',
            },
          })

        if (url.searchParams.get('error')) {
          await consumeOAuthStateCookie()
          return fail('denied')
        }

        const oauth = await consumeOAuthStateCookie()
        const code = url.searchParams.get('code')
        const state = url.searchParams.get('state')

        if (!oauth || !code || !state || oauth.state !== state) {
          return fail('invalid_state')
        }

        const config = getDiscordConfig(origin)
        if (!config) {
          return fail('config')
        }

        const body = new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: config.redirectUri,
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code_verifier: oauth.verifier,
        })

        let discordUser: DiscordUserResponse
        try {
          const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body,
          })
          if (!tokenRes.ok) {
            return fail('oauth_failed')
          }

          const tokenData = await tokenRes.json<DiscordTokenResponse>()
          if (!tokenData.access_token) {
            return fail('oauth_failed')
          }

          const userRes = await fetch('https://discord.com/api/users/@me', {
            headers: { Authorization: `Bearer ${tokenData.access_token}` },
          })
          if (!userRes.ok) {
            return fail('oauth_failed')
          }

          discordUser = await userRes.json<DiscordUserResponse>()
        } catch (err) {
          console.error('discord oauth exchange failed', err)
          return fail('oauth_failed')
        }

        if (!discordUser.id || !discordUser.username) {
          return fail('oauth_failed')
        }

        const allowed = await isWhitelistedDiscordUser(String(discordUser.id))
        if (!allowed) {
          return fail('not_allowed')
        }

        await setSessionCookie({
          id: String(discordUser.id),
          username: String(discordUser.username),
          displayName: String(discordUser.global_name || discordUser.username),
          avatarUrl: getDiscordAvatarUrl(
            String(discordUser.id),
            typeof discordUser.avatar === 'string' ? discordUser.avatar : null,
          ),
        })

        return new Response(null, {
          status: 302,
          headers: {
            Location: '/admin',
            'Cache-Control': 'no-store',
          },
        })
      },
    },
  },
})
