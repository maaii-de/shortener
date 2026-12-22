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
      let data: ShortenResponse | null = null
      try {
        data = await res.json<ShortenResponse>()
      } catch {
        data = null
      }
      if (!res.ok || !data?.code) {
        throw new Error(data?.error || `Request failed (${res.status})`)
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
          <p className="mt-2 text-(--muted) text-base">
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
            className="min-h-12.5 min-w-0 flex-1 basis-60 rounded-md border border-(--line) bg-(--surface) px-4 py-2.5 text-base text-(--ink) placeholder:text-(--muted) focus:border-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ink) disabled:opacity-60"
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
              className="rounded-md border border-(--danger-line) bg-(--danger-bg) px-4 py-2.5 text-sm text-(--danger)"
            >
              {error}
            </p>
          ) : null}

          {latest ? (
            <div
              role="status"
              aria-label="New short link"
              className="flex flex-wrap justify-between items-center gap-3 bg-(--selected) px-4 py-3 border border-(--line) rounded-md"
            >
              <div className="flex-1 min-w-0">
                <a
                  href={`/${latest.code}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono font-semibold text-[0.96875rem] text-(--ink) decoration-(--ink) underline underline-offset-4 break-all"
                >
                  {latest.shortUrl}
                </a>
                <p
                  title={latest.url}
                  className="mt-0.5 text-(--muted) text-sm truncate"
                >
                  {latest.url}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(latest.shortUrl)}
                  className="bg-(--surface) hover:bg-(--paper) px-3 py-1.5 border border-(--ink) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-medium text-(--ink) text-sm cursor-pointer"
                >
                  {copied ? 'Copied' : 'Copy link'}
                </button>
                <a
                  href={`/${latest.code}`}
                  target="_blank"
                  rel="noreferrer"
                  className="bg-(--surface) px-3 py-1.5 border border-(--line) hover:border-(--ink) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-medium text-(--ink) text-sm"
                >
                  Open link
                </a>
              </div>
            </div>
          ) : null}
        </div>

        <p className="text-(--muted) text-sm">
          Need API access?{' '}
          <Link
            to="/docs"
            className="focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-medium text-(--ink) decoration-(--line) hover:decoration-(--ink) underline underline-offset-4"
          >
            Read API docs
          </Link>
        </p>
      </section>
    </main>
  )
}
