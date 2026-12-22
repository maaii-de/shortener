import { createFileRoute } from '@tanstack/react-router'
import { resolveRequestOrigin } from '#/lib/auth'
import { normalizeUrl } from '#/lib/links'
import { insertShortLink } from '#/lib/links.server'
import { authenticateApiAccess } from '#/lib/session.server'

export const Route = createFileRoute('/api/shorten')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await authenticateApiAccess(request, {
          allowAnonymousSameHost: true,
        })
        if (!auth.ok) {
          return Response.json(
            { error: auth.error },
            { status: auth.status, headers: { 'Cache-Control': 'no-store' } },
          )
        }

        let body: { url?: unknown }
        try {
          body = await request.json<{ url?: unknown }>()
        } catch {
          return Response.json(
            { error: 'Invalid JSON body' },
            { status: 400, headers: { 'Cache-Control': 'no-store' } },
          )
        }

        if (typeof body.url !== 'string') {
          return Response.json(
            { error: 'Field "url" must be a string' },
            { status: 400, headers: { 'Cache-Control': 'no-store' } },
          )
        }

        let normalizedUrl: string
        try {
          normalizedUrl = normalizeUrl(body.url)
        } catch (err) {
          return Response.json(
            {
              error: err instanceof Error ? err.message : 'Invalid URL',
            },
            { status: 400, headers: { 'Cache-Control': 'no-store' } },
          )
        }

        try {
          const link = await insertShortLink(normalizedUrl)
          const origin = resolveRequestOrigin(
            request,
            process.env.PUBLIC_ORIGIN,
          )
          return Response.json(
            {
              ...link,
              shortUrl: `${origin}/${link.code}`,
            },
            { status: 201, headers: { 'Cache-Control': 'no-store' } },
          )
        } catch (err) {
          console.error('shorten failed', err)
          return Response.json(
            { error: 'Internal server error' },
            { status: 500, headers: { 'Cache-Control': 'no-store' } },
          )
        }
      },
    },
  },
})
