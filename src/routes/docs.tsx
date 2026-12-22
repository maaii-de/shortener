import { useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { getHomeContext } from '#/lib/link-fns'

export const Route = createFileRoute('/docs')({
  loader: () => getHomeContext(),
  component: DocsPage,
})

function DocsPage() {
  const { origin, signedIn } = Route.useLoaderData()
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedId(id)
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current))
      }, 1600)
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  }

  const shortenCmd = `curl -X POST ${origin}/api/shorten \\
  -H "Authorization: Bearer maaii_your_api_key" \\
  -H "Content-Type: application/json" \\
  -d '{"url":"https://example.com/article"}'`

  const getCmd = `curl ${origin}/api/links?code=Ab12Cd \\
  -H "Authorization: Bearer maaii_your_api_key"`

  const deleteCmd = `curl -X DELETE ${origin}/api/links?code=Ab12Cd \\
  -H "Authorization: Bearer maaii_your_api_key"`

  return (
    <main>
      <header className="ts-topbar">
        <Link to="/" className="ts-brand">
          maaii.de
        </Link>
        <nav aria-label="Primary" className="ts-nav">
          <Link to="/" className="ts-nav-link">
            Shorten
          </Link>
          <Link to="/docs" aria-current="page" className="ts-nav-link">
            API
          </Link>
          {signedIn ? (
            <Link
              to="/admin"
              search={{ tab: 'dashboard' }}
              className="ts-nav-link"
            >
              Open backend
            </Link>
          ) : (
            <Link to="/login" className="ts-nav-link">
              Sign in
            </Link>
          )}
        </nav>
      </header>

      <section className="ts-docs" aria-labelledby="api-heading">
        <div aria-live="polite" className="sr-only">
          {copiedId ? 'Copied to clipboard' : ''}
        </div>

        <h1 id="api-heading" className="ts-opener-title">
          API
        </h1>
        <p className="mt-2 max-w-2xl text-base text-[var(--muted)]">
          Use Bearer API keys from whitelisted Discord accounts, or call{' '}
          <code className="font-mono text-[var(--ink)]">POST /api/shorten</code>{' '}
          from the same host.
        </p>

        <div className="ts-api-list">
          <div className="ts-api-row">
            <div>
              <h2 className="text-base font-semibold text-[var(--ink)]">
                <code className="font-mono">POST /api/shorten</code>
              </h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Create a short link. API key is optional for same-host requests.
                Returns HTTP 201 with{' '}
                <code className="font-mono text-[var(--ink)]">code</code>,{' '}
                <code className="font-mono text-[var(--ink)]">shortUrl</code>,{' '}
                <code className="font-mono text-[var(--ink)]">url</code>,{' '}
                <code className="font-mono text-[var(--ink)]">clicks</code>, and{' '}
                <code className="font-mono text-[var(--ink)]">createdAt</code>.
              </p>
              <button
                type="button"
                onClick={() => copyText('shorten', shortenCmd)}
                className="mt-3 cursor-pointer rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
              >
                {copiedId === 'shorten' ? 'Copied' : 'Copy curl'}
              </button>
            </div>
            <pre className="ts-code">
              <code>{shortenCmd}</code>
            </pre>
          </div>

          <div className="ts-api-row">
            <div>
              <h2 className="text-base font-semibold text-[var(--ink)]">
                <code className="font-mono">GET /api/links</code>
              </h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                List the 50 newest links, or pass{' '}
                <code className="font-mono text-[var(--ink)]">
                  ?code=Ab12Cd
                </code>{' '}
                for one link and its click count.
              </p>
              <button
                type="button"
                onClick={() => copyText('get', getCmd)}
                className="mt-3 cursor-pointer rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
              >
                {copiedId === 'get' ? 'Copied' : 'Copy curl'}
              </button>
            </div>
            <pre className="ts-code">
              <code>{getCmd}</code>
            </pre>
          </div>

          <div className="ts-api-row">
            <div>
              <h2 className="text-base font-semibold text-[var(--ink)]">
                <code className="font-mono">DELETE /api/links</code>
              </h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Delete a link by passing{' '}
                <code className="font-mono text-[var(--ink)]">
                  ?code=Ab12Cd
                </code>
                .
              </p>
              <button
                type="button"
                onClick={() => copyText('delete', deleteCmd)}
                className="mt-3 cursor-pointer rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
              >
                {copiedId === 'delete' ? 'Copied' : 'Copy curl'}
              </button>
            </div>
            <pre className="ts-code">
              <code>{deleteCmd}</code>
            </pre>
          </div>
        </div>

        <dl className="ts-status-list" aria-label="Status codes">
          <div>
            <dt>200 / 201</dt>
            <dd>OK or created</dd>
          </div>
          <div>
            <dt>400</dt>
            <dd>Invalid JSON, URL, or code</dd>
          </div>
          <div>
            <dt>401</dt>
            <dd>Missing or invalid key</dd>
          </div>
          <div>
            <dt>403</dt>
            <dd>Owner not whitelisted</dd>
          </div>
          <div>
            <dt>404</dt>
            <dd>Link not found</dd>
          </div>
        </dl>
      </section>
    </main>
  )
}
