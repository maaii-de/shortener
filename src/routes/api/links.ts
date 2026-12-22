import { createFileRoute } from '@tanstack/react-router'
import { resolveRequestOrigin } from '#/lib/auth'
import { isValidCode } from '#/lib/links'
import {
  deleteLinkByCode,
  getLinkByCode,
  listRecentLinks,
} from '#/lib/links.server'
import { authenticateApiAccess } from '#/lib/session.server'

export const Route = createFileRoute('/api/links')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authenticateApiAccess(request, {
          allowAnonymousSameHost: false,
        })
        if (!auth.ok) {
          return Response.json(
            { error: auth.error },
            { status: auth.status, headers: { 'Cache-Control': 'no-store' } },
          )
        }

        const url = new URL(request.url)
        const origin = resolveRequestOrigin(request, process.env.PUBLIC_ORIGIN)
        const code = url.searchParams.get('code')

        try {
          if (code !== null) {
            if (!isValidCode(code)) {
              return Response.json(
                { error: 'Invalid code' },
                { status: 400, headers: { 'Cache-Control': 'no-store' } },
              )
            }
            const link = await getLinkByCode(code)
            if (!link) {
              return Response.json(
                { error: 'Link not found' },
                { status: 404, headers: { 'Cache-Control': 'no-store' } },
              )
            }
            return Response.json(
              { ...link, shortUrl: `${origin}/${link.code}` },
              { status: 200, headers: { 'Cache-Control': 'no-store' } },
            )
          }

          const links = await listRecentLinks(50)
          return Response.json(
            {
              links: links.map((link) => ({
                ...link,
                shortUrl: `${origin}/${link.code}`,
              })),
            },
            { status: 200, headers: { 'Cache-Control': 'no-store' } },
          )
        } catch (err) {
          console.error('list links failed', err)
          return Response.json(
            { error: 'Internal server error' },
            { status: 500, headers: { 'Cache-Control': 'no-store' } },
          )
        }
      },

      DELETE: async ({ request }) => {
        const auth = await authenticateApiAccess(request, {
          allowAnonymousSameHost: false,
        })
        if (!auth.ok) {
          return Response.json(
            { error: auth.error },
            { status: auth.status, headers: { 'Cache-Control': 'no-store' } },
          )
        }

        const url = new URL(request.url)
        const code = url.searchParams.get('code')
        if (!code || !isValidCode(code)) {
          return Response.json(
            { error: 'Query parameter "code" is required and must be valid' },
            { status: 400, headers: { 'Cache-Control': 'no-store' } },
          )
        }

        try {
          const deleted = await deleteLinkByCode(code)
          if (!deleted) {
            return Response.json(
              { error: 'Link not found' },
              { status: 404, headers: { 'Cache-Control': 'no-store' } },
            )
          }

          return Response.json(
            { deleted: code },
            { status: 200, headers: { 'Cache-Control': 'no-store' } },
          )
        } catch (err) {
          console.error('delete link failed', err)
          return Response.json(
            { error: 'Internal server error' },
            { status: 500, headers: { 'Cache-Control': 'no-store' } },
          )
        }
      },
    },
  },
})
