import { useRef, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { getHomeContext } from '#/lib/link-fns'
import type { LinkRecord } from '#/lib/links'

interface ShortenResponse extends LinkRecord {
  shortUrl?: string
  error?: string
}

export const Route = createFileRoute('/')({
  loader: () => getHomeContext(),
  component: Home,
})

function Home() {
  const { origin, signedIn } = Route.useLoaderData()
  const inputRef = useRef<HTMLInputElement>(null)

  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [latest, setLatest] = useState<
    (LinkRecord & { shortUrl: string }) | null
  >(null)
  const [copied, setCopied] = useState(false)

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setError('Could not copy to clipboard')
    }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitting) return
    setError(null)
    setSubmitting(true)
    try {
      const res = await fetch('/api/shorten', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      })
      const data = (await res.json()) as ShortenResponse
      if (!res.ok) {
        throw new Error(data.error || 'Could not shorten link')
      }
      setLatest({
        ...data,
        shortUrl: data.shortUrl || `${origin}/${data.code}`,
      })
      setUrl('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not shorten link')
      inputRef.current?.focus()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main>
      <header className="ts-topbar">
        <Link to="/" className="ts-brand">
          maaii.de
        </Link>
        <nav aria-label="Primary" className="ts-nav">
          <Link to="/docs" className="ts-nav-link">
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

      <section className="ts-opener" aria-labelledby="shorten-heading">
        <div>
          <h1 id="shorten-heading" className="ts-opener-title">
            Shorten a link
          </h1>
          <p className="mt-2 text-base text-[var(--muted)]">
            Paste any URL to get a maaii.de short link.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="ts-opener-form" noValidate>
          <label htmlFor="long-url" className="sr-only">
            Destination URL
          </label>
          <input
            ref={inputRef}
            id="long-url"
            name="url"
            type="text"
            inputMode="url"
            autoComplete="off"
            placeholder="https://example.com/long-article"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={submitting}
            className="min-h-[3.125rem] min-w-0 flex-1 basis-[15rem] rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] disabled:opacity-60"
          />
          <button type="submit" disabled={submitting} className="ts-button">
            {submitting ? 'Shortening…' : 'Shorten link'}
          </button>
        </form>

        <div className="ts-opener-feedback">
          <div aria-live="polite" className="sr-only">
            {copied ? 'Copied to clipboard' : ''}
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-md border border-[var(--danger-line)] bg-[var(--danger-bg)] px-4 py-2.5 text-sm text-[var(--danger)]"
            >
              {error}
            </p>
          ) : null}

          {latest ? (
            <div
              role="status"
              aria-label="New short link"
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--line)] bg-[var(--selected)] px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <a
                  href={`/${latest.code}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[0.96875rem] font-semibold text-[var(--ink)] underline decoration-[var(--ink)] underline-offset-4 break-all"
                >
                  {latest.shortUrl}
                </a>
                <p
                  title={latest.url}
                  className="mt-0.5 truncate text-sm text-[var(--muted)]"
                >
                  {latest.url}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(latest.shortUrl)}
                  className="cursor-pointer rounded-md border border-[var(--ink)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--paper)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
                >
                  {copied ? 'Copied' : 'Copy link'}
                </button>
                <a
                  href={`/${latest.code}`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
                >
                  Open link
                </a>
              </div>
            </div>
          ) : null}
        </div>

        <p className="text-sm text-[var(--muted)]">
          Need API access?{' '}
          <Link
            to="/docs"
            className="font-medium text-[var(--ink)] underline decoration-[var(--line)] underline-offset-4 hover:decoration-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
          >
            Read API docs
          </Link>
        </p>
      </section>
    </main>
  )
}
