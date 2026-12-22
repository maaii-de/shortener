import { Link, createFileRoute } from '@tanstack/react-router'
import { isValidCode } from '#/lib/links'

export const Route = createFileRoute('/$code')({
  server: {
    handlers: {
      GET: async ({ params, next }) => {
        if (!isValidCode(params.code)) {
          return new Response('Not Found', { status: 404 })
        }

        const { getDb } = await import('#/db')
        const sql = getDb()
        const rows = (await sql`
          UPDATE links
          SET clicks = clicks + 1
          WHERE code = ${params.code}
          RETURNING url
        `) as Array<{ url?: string }>

        const destination = rows[0]?.url
        if (typeof destination === 'string') {
          return new Response(null, {
            status: 302,
            headers: {
              Location: destination,
              'Cache-Control': 'no-store',
            },
          })
        }

        const { setResponseStatus } =
          await import('@tanstack/react-start/server')
        setResponseStatus(404)
        return next()
      },
    },
  },
  component: NotFoundLink,
})

function NotFoundLink() {
  return (
    <main className="flex flex-col justify-center items-start mx-auto px-5 py-16 max-w-2xl min-h-screen">
      <h1 className="ts-title text-3xl text-(--ink)">Link not found</h1>
      <p className="mt-2 text-[0.96875rem] text-(--muted)">
        This short URL does not exist or was deleted.
      </p>
      <Link to="/" className="mt-6 ts-button">
        Back to maaii.de
      </Link>
    </main>
  )
}
