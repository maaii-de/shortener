import { useRef, useState } from 'react'
import {
  Link,
  createFileRoute,
  redirect,
  useRouter,
} from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { getSessionFn, logoutFn } from '#/lib/auth-fns'
import {
  addWhitelistUser,
  createApiKey,
  createLink,
  deleteLink,
  getAdminData,
  removeWhitelistUser,
  revokeApiKey,
} from '#/lib/link-fns'
import type { LinkRecord } from '#/lib/links'

type AdminTab = 'dashboard' | 'links' | 'keys' | 'whitelist'

export const Route = createFileRoute('/admin')({
  validateSearch: (search: Record<string, unknown>): { tab: AdminTab } => {
    const raw = search.tab
    if (raw === 'links' || raw === 'keys' || raw === 'whitelist') {
      return { tab: raw }
    }
    return { tab: 'dashboard' }
  },
  beforeLoad: async () => {
    const session = await getSessionFn()
    if (!session) {
      throw redirect({ to: '/login' })
    }
  },
  loader: () => getAdminData(),
  component: AdminPage,
})

function formatDate(iso: string | null): string {
  if (!iso) return 'Never'
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function AdminPage() {
  const { origin, user, stats, links, apiKeys, whitelist, envWhitelist } =
    Route.useLoaderData()
  const { tab } = Route.useSearch()
  const router = useRouter()
  const createLinkFn = useServerFn(createLink)
  const deleteLinkFn = useServerFn(deleteLink)
  const createApiKeyFn = useServerFn(createApiKey)
  const revokeApiKeyFn = useServerFn(revokeApiKey)
  const addWhitelistFn = useServerFn(addWhitelistUser)
  const removeWhitelistFn = useServerFn(removeWhitelistUser)
  const logout = useServerFn(logoutFn)
  const inputRef = useRef<HTMLInputElement>(null)

  const [url, setUrl] = useState('')
  const [keyName, setKeyName] = useState('')
  const [discordIdInput, setDiscordIdInput] = useState('')
  const [noteInput, setNoteInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  const [latest, setLatest] = useState<LinkRecord | null>(null)
  const [newRawKey, setNewRawKey] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const listedClicks = links.reduce((sum, link) => sum + link.clicks, 0)
  const envSet = new Set(envWhitelist)

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedId(id)
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current))
      }, 1600)
    } catch {
      setError('Could not copy to clipboard')
    }
  }

  const handleShorten = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitting) return
    setError(null)
    setSubmitting(true)
    try {
      const created = await createLinkFn({ data: { url } })
      setLatest(created)
      setUrl('')
      await router.invalidate({ sync: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not shorten link')
      inputRef.current?.focus()
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteLink = async (code: string) => {
    if (busyId) return
    setError(null)
    setBusyId(`link:${code}`)
    try {
      await deleteLinkFn({ data: { code } })
      if (latest?.code === code) {
        setLatest(null)
      }
      await router.invalidate({ sync: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete link')
    } finally {
      setBusyId(null)
    }
  }

  const handleCreateKey = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitting) return
    setError(null)
    setSubmitting(true)
    try {
      const result = await createApiKeyFn({ data: { name: keyName } })
      setNewRawKey(result.rawKey)
      setKeyName('')
      await router.invalidate({ sync: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create API key')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRevokeKey = async (id: string) => {
    if (busyId) return
    setError(null)
    setBusyId(`key:${id}`)
    try {
      await revokeApiKeyFn({ data: { id } })
      await router.invalidate({ sync: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke API key')
    } finally {
      setBusyId(null)
    }
  }

  const handleAddWhitelist = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submitting) return
    setError(null)
    setSubmitting(true)
    try {
      await addWhitelistFn({
        data: { discordId: discordIdInput, note: noteInput },
      })
      setDiscordIdInput('')
      setNoteInput('')
      await router.invalidate({ sync: true })
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not add user to whitelist',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const handleRemoveWhitelist = async (discordId: string) => {
    if (busyId) return
    setError(null)
    setBusyId(`wl:${discordId}`)
    try {
      await removeWhitelistFn({ data: { discordId } })
      await router.invalidate({ sync: true })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not remove user from whitelist',
      )
    } finally {
      setBusyId(null)
    }
  }

  const handleLogout = async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      await logout()
      await router.navigate({ to: '/login' })
    } finally {
      setSigningOut(false)
    }
  }

  const handleCellFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    const target = e.target
    if (target instanceof HTMLElement && target.closest('td')) {
      target.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: 'instant',
      })
    }
  }

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'links', label: 'Shortened links' },
    { id: 'keys', label: 'API keys' },
    { id: 'whitelist', label: 'Whitelist' },
  ]

  return (
    <main>
      <header className="ts-admin-head">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link to="/" className="ts-brand">
              maaii.de
            </Link>
            <nav
              role="tablist"
              aria-label="Backend sections"
              className="ts-tabs"
            >
              {tabs.map((item) => (
                <Link
                  key={item.id}
                  to="/admin"
                  search={{ tab: item.id }}
                  role="tab"
                  aria-selected={tab === item.id}
                  aria-current={tab === item.id ? 'page' : undefined}
                  className="ts-tab"
                  data-active={tab === item.id ? 'true' : undefined}
                  onClick={() => setError(null)}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-3 pb-2">
            <div className="flex items-center gap-2 text-sm">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt=""
                  width={28}
                  height={28}
                  className="border border-(--line) rounded-full"
                />
              ) : null}
              <span className="font-medium text-(--ink)">
                {user.displayName}
              </span>
              <span className="text-(--muted)">{`@${user.username}`}</span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="bg-(--surface) disabled:opacity-60 px-3 py-1.5 border border-(--line) hover:border-(--ink) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-medium text-(--ink) text-sm cursor-pointer disabled:cursor-not-allowed"
            >
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </div>
      </header>

      <div aria-live="polite" className="sr-only">
        {copiedId ? 'Copied to clipboard' : ''}
      </div>

      {tab === 'dashboard' ? (
        <section
          role="tabpanel"
          aria-label="Dashboard"
          className="ts-ledger-room"
        >
          <div className="title">
            <h1 className="ts-title">Dashboard</h1>
            <p className="mt-1 font-normal text-(--muted) text-sm">
              Totals across maaii.de.
            </p>
          </div>

          <div className="feedback">
            <div className="ts-metrics">
              <div className="ts-metric">
                <span className="ts-metric-label">Total links</span>
                <span className="ts-metric-value">{stats.totalLinks}</span>
              </div>
              <div className="ts-metric">
                <span className="ts-metric-label">Total clicks</span>
                <span className="ts-metric-value">{stats.totalClicks}</span>
              </div>
              <div className="ts-metric">
                <span className="ts-metric-label">Last 7 days</span>
                <span className="ts-metric-value">{stats.linksLast7Days}</span>
              </div>
              <div className="ts-metric">
                <span className="ts-metric-label">API keys</span>
                <span className="ts-metric-value">{stats.activeKeys}</span>
              </div>
              <div className="ts-metric">
                <span className="ts-metric-label">Whitelisted</span>
                <span className="ts-metric-value">
                  {stats.whitelistedUsers}
                </span>
              </div>
            </div>

            {error ? (
              <p
                role="alert"
                className="bg-(--danger-bg) px-4 py-2.5 border border-(--danger-line) rounded-md text-(--danger) text-sm"
              >
                {error}
              </p>
            ) : null}
          </div>

          <div className="work" onFocus={handleCellFocus}>
            <table data-table="links">
              <caption>Top clicked links</caption>
              <thead>
                <tr>
                  <th scope="col">Short code</th>
                  <th scope="col">Destination</th>
                  <th scope="col" data-number="">
                    Clicks
                  </th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {stats.topLinks.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-(--muted) text-sm">
                      No links yet.{' '}
                      <Link
                        to="/admin"
                        search={{ tab: 'links' }}
                        className="font-medium text-(--ink) underline underline-offset-4"
                      >
                        Create your first link
                      </Link>
                      .
                    </td>
                  </tr>
                ) : (
                  stats.topLinks.map((link) => (
                    <tr key={link.code}>
                      <th scope="row" data-code="">
                        <a
                          href={`/${link.code}`}
                          target="_blank"
                          rel="noreferrer"
                          className="focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-mono font-semibold text-[0.9375rem] text-(--ink) decoration-(--line) hover:decoration-(--ink) underline underline-offset-4"
                        >
                          {`/${link.code}`}
                        </a>
                      </th>
                      <td data-cell="url" className="max-w-104">
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noreferrer"
                          title={link.url}
                          className="block focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 text-[0.9375rem] text-(--muted) hover:text-(--ink) truncate"
                        >
                          {link.url}
                        </a>
                      </td>
                      <td
                        data-cell="clicks"
                        data-number=""
                        className="font-medium text-[0.9375rem] text-(--ink)"
                      >
                        {link.clicks}
                      </td>
                      <td data-cell="actions">
                        <div className="flex flex-wrap justify-end items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              copyText(
                                `top:${link.code}`,
                                `${origin}/${link.code}`,
                              )
                            }
                            className="bg-(--paper) px-2.5 py-1.5 border border-(--line) hover:border-(--ink) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-medium text-(--ink) text-sm whitespace-nowrap cursor-pointer"
                          >
                            {copiedId === `top:${link.code}`
                              ? 'Copied'
                              : 'Copy link'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="scope">
            <span>
              Showing top{' '}
              <strong className="font-semibold text-(--ink)">
                {stats.topLinks.length}
              </strong>{' '}
              by clicks
            </span>
            <Link
              to="/admin"
              search={{ tab: 'links' }}
              className="focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-medium text-(--ink) decoration-(--line) hover:decoration-(--ink) underline underline-offset-4"
            >
              Manage shortened links
            </Link>
          </div>
        </section>
      ) : null}

      {tab === 'links' ? (
        <section
          role="tabpanel"
          aria-label="Shortened links"
          className="ts-ledger-room"
        >
          <div className="title">
            <h1 className="ts-title">Shortened links</h1>
            <p className="mt-1 font-normal text-(--muted) text-sm">
              Paste a URL to create a short link and count clicks.
            </p>
          </div>

          <form onSubmit={handleShorten} className="tools" noValidate>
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
              className="flex-1 bg-(--surface) disabled:opacity-60 px-3.5 py-2 border border-(--line) focus:border-(--ink) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 min-h-11.5 text-[0.96875rem] text-(--ink) placeholder:text-(--muted) basis-60"
            />
            <button type="submit" disabled={submitting} className="ts-button">
              {submitting ? 'Shortening…' : 'Shorten link'}
            </button>
          </form>

          <div className="feedback">
            {error ? (
              <p
                role="alert"
                className="bg-(--danger-bg) px-4 py-2.5 border border-(--danger-line) rounded-md text-(--danger) text-sm"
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
                    {`${origin}/${latest.code}`}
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
                    onClick={() =>
                      copyText(`new:${latest.code}`, `${origin}/${latest.code}`)
                    }
                    className="bg-(--surface) hover:bg-(--paper) px-3 py-1.5 border border-(--ink) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-medium text-(--ink) text-sm cursor-pointer"
                  >
                    {copiedId === `new:${latest.code}` ? 'Copied' : 'Copy link'}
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

          <div className="work" onFocus={handleCellFocus}>
            <table data-table="links">
              <caption>
                Recent links
                {links.length === 50 ? ' (showing 50 newest)' : ''}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Short code</th>
                  <th scope="col">Destination</th>
                  <th scope="col" data-number="">
                    Clicks
                  </th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {links.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-(--muted) text-sm">
                      No links yet. Paste a URL above to create one.
                    </td>
                  </tr>
                ) : (
                  links.map((link) => (
                    <tr
                      key={link.code}
                      data-selected={
                        latest?.code === link.code ? 'true' : undefined
                      }
                    >
                      <th scope="row" data-code="">
                        <a
                          href={`/${link.code}`}
                          target="_blank"
                          rel="noreferrer"
                          className="focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-mono font-semibold text-[0.9375rem] text-(--ink) decoration-(--line) hover:decoration-(--ink) underline underline-offset-4"
                        >
                          {`/${link.code}`}
                        </a>
                      </th>
                      <td data-cell="url" className="max-w-104">
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noreferrer"
                          title={link.url}
                          className="block focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 text-[0.9375rem] text-(--muted) hover:text-(--ink) truncate"
                        >
                          {link.url}
                        </a>
                      </td>
                      <td
                        data-cell="clicks"
                        data-number=""
                        className="font-medium text-[0.9375rem] text-(--ink)"
                      >
                        {link.clicks}
                      </td>
                      <td data-cell="actions">
                        <div className="flex flex-wrap justify-end items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              copyText(
                                `link:${link.code}`,
                                `${origin}/${link.code}`,
                              )
                            }
                            className="bg-(--paper) px-2.5 py-1.5 border border-(--line) hover:border-(--ink) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-medium text-(--ink) text-sm whitespace-nowrap cursor-pointer"
                          >
                            {copiedId === `link:${link.code}`
                              ? 'Copied'
                              : 'Copy link'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLink(link.code)}
                            disabled={busyId === `link:${link.code}`}
                            className="hover:bg-(--danger-bg) disabled:opacity-50 px-2.5 py-1.5 border border-transparent hover:border-(--danger-line) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-medium text-(--muted) hover:text-(--danger) text-sm whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                          >
                            {busyId === `link:${link.code}`
                              ? 'Deleting…'
                              : 'Delete link'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="scope">
            <span>
              <strong className="font-semibold text-(--ink)">
                {links.length}
              </strong>{' '}
              {links.length === 1 ? 'link' : 'links'} listed
              {links.length === 50 ? ' (limit 50 newest)' : ''}
            </span>
            <span>
              <strong className="font-semibold text-(--ink)">
                {listedClicks}
              </strong>{' '}
              {listedClicks === 1 ? 'click' : 'clicks'} across listed links
            </span>
          </div>
        </section>
      ) : null}

      {tab === 'keys' ? (
        <section
          role="tabpanel"
          aria-label="API keys"
          className="ts-ledger-room"
        >
          <div className="title">
            <h1 className="ts-title">API keys</h1>
            <p className="mt-1 font-normal text-(--muted) text-sm">
              Bearer keys work only while the owner stays whitelisted.
            </p>
          </div>

          <form onSubmit={handleCreateKey} className="tools" noValidate>
            <label htmlFor="key-name" className="sr-only">
              Key name
            </label>
            <input
              id="key-name"
              name="name"
              type="text"
              autoComplete="off"
              placeholder="CLI script or app name"
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              disabled={submitting}
              className="flex-1 bg-(--surface) disabled:opacity-60 px-3.5 py-2 border border-(--line) focus:border-(--ink) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 min-h-11.5 text-[0.96875rem] text-(--ink) placeholder:text-(--muted) basis-60"
            />
            <button type="submit" disabled={submitting} className="ts-button">
              {submitting ? 'Creating…' : 'Create key'}
            </button>
          </form>

          <div className="feedback">
            {error ? (
              <p
                role="alert"
                className="bg-(--danger-bg) px-4 py-2.5 border border-(--danger-line) rounded-md text-(--danger) text-sm"
              >
                {error}
              </p>
            ) : null}

            {newRawKey ? (
              <div
                role="status"
                aria-label="New API key"
                className="flex flex-wrap justify-between items-center gap-3 bg-(--selected) px-4 py-3 border border-(--line) rounded-md"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-(--ink) text-sm">
                    Copy this key now. It is shown only once.
                  </p>
                  <code className="block mt-1 font-mono text-(--ink) text-sm break-all">
                    {newRawKey}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('rawkey', newRawKey)}
                  className="bg-(--surface) hover:bg-(--paper) px-3 py-1.5 border border-(--ink) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-medium text-(--ink) text-sm cursor-pointer shrink-0"
                >
                  {copiedId === 'rawkey' ? 'Copied' : 'Copy key'}
                </button>
              </div>
            ) : null}
          </div>

          <div className="work" onFocus={handleCellFocus}>
            <table data-table="records">
              <caption>Issued API keys</caption>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Prefix</th>
                  <th scope="col">Owner</th>
                  <th scope="col">Last used</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {apiKeys.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-(--muted) text-sm">
                      No API keys yet. Create one above.
                    </td>
                  </tr>
                ) : (
                  apiKeys.map((key) => (
                    <tr key={key.id}>
                      <th scope="row">{key.name}</th>
                      <td
                        data-label="Prefix"
                        data-code=""
                        className="font-mono text-sm"
                      >
                        {`${key.keyPrefix}…`}
                      </td>
                      <td
                        data-label="Owner"
                        data-code=""
                        className="font-mono text-(--muted) text-sm"
                      >
                        {key.discordId}
                      </td>
                      <td
                        data-label="Last used"
                        className="text-(--muted) text-sm"
                      >
                        {formatDate(key.lastUsedAt)}
                      </td>
                      <td data-cell="actions">
                        <div className="flex flex-wrap justify-end items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleRevokeKey(key.id)}
                            disabled={busyId === `key:${key.id}`}
                            className="hover:bg-(--danger-bg) disabled:opacity-50 px-2.5 py-1.5 border border-transparent hover:border-(--danger-line) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-medium text-(--muted) hover:text-(--danger) text-sm whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                          >
                            {busyId === `key:${key.id}`
                              ? 'Revoking…'
                              : 'Revoke key'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="scope">
            <span>
              <strong className="font-semibold text-(--ink)">
                {apiKeys.length}
              </strong>{' '}
              {apiKeys.length === 1 ? 'key' : 'keys'} issued
            </span>
            <Link
              to="/docs"
              className="font-medium text-(--ink) decoration-(--line) hover:decoration-(--ink) underline underline-offset-4"
            >
              Read API docs
            </Link>
          </div>
        </section>
      ) : null}

      {tab === 'whitelist' ? (
        <section
          role="tabpanel"
          aria-label="Whitelist"
          className="ts-ledger-room"
        >
          <div className="title">
            <h1 className="ts-title">Whitelist</h1>
            <p className="mt-1 font-normal text-(--muted) text-sm">
              Only these Discord user IDs can sign in and use API keys.
            </p>
          </div>

          <form onSubmit={handleAddWhitelist} className="tools" noValidate>
            <label htmlFor="discord-id" className="sr-only">
              Discord user ID
            </label>
            <input
              id="discord-id"
              name="discordId"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Discord user ID (17-20 digits)"
              value={discordIdInput}
              onChange={(e) => setDiscordIdInput(e.target.value)}
              disabled={submitting}
              className="flex-1 bg-(--surface) disabled:opacity-60 px-3.5 py-2 border border-(--line) focus:border-(--ink) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 min-h-11.5 placeholder:font-sans font-mono text-(--ink) placeholder:text-(--muted) text-sm basis-52"
            />
            <label htmlFor="whitelist-note" className="sr-only">
              Note
            </label>
            <input
              id="whitelist-note"
              name="note"
              type="text"
              autoComplete="off"
              placeholder="Note (optional)"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              disabled={submitting}
              className="flex-1 bg-(--surface) disabled:opacity-60 px-3.5 py-2 border border-(--line) focus:border-(--ink) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 min-h-11.5 text-(--ink) placeholder:text-(--muted) text-sm basis-40"
            />
            <button type="submit" disabled={submitting} className="ts-button">
              {submitting ? 'Adding…' : 'Add user'}
            </button>
          </form>

          <div className="feedback">
            {error ? (
              <p
                role="alert"
                className="bg-(--danger-bg) px-4 py-2.5 border border-(--danger-line) rounded-md text-(--danger) text-sm"
              >
                {error}
              </p>
            ) : null}
          </div>

          <div className="work" onFocus={handleCellFocus}>
            <table data-table="records">
              <caption>Allowed Discord accounts</caption>
              <thead>
                <tr>
                  <th scope="col">Discord ID</th>
                  <th scope="col">Note</th>
                  <th scope="col">Source</th>
                  <th scope="col">Added</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {envWhitelist.map((id) => (
                  <tr key={`env:${id}`}>
                    <th scope="row" data-code="" className="font-mono text-sm">
                      {id}
                    </th>
                    <td data-label="Note" className="text-(--muted) text-sm">
                      Bootstrap owner
                    </td>
                    <td data-label="Source" className="text-(--muted) text-sm">
                      Env
                    </td>
                    <td data-label="Added" className="text-(--muted) text-sm">
                      —
                    </td>
                    <td
                      data-label="Actions"
                      className="text-(--muted) text-sm text-end"
                    >
                      Read-only
                    </td>
                  </tr>
                ))}

                {whitelist
                  .filter((entry) => !envSet.has(entry.discordId))
                  .map((entry) => {
                    const isSelf = entry.discordId === user.id
                    return (
                      <tr key={entry.discordId}>
                        <th
                          scope="row"
                          data-code=""
                          className="font-mono text-sm"
                        >
                          {entry.discordId}
                        </th>
                        <td
                          data-label="Note"
                          className="text-(--muted) text-sm"
                        >
                          {entry.note || '—'}
                        </td>
                        <td
                          data-label="Source"
                          className="text-(--muted) text-sm"
                        >
                          Database
                        </td>
                        <td
                          data-label="Added"
                          className="text-(--muted) text-sm"
                        >
                          {formatDate(entry.createdAt)}
                        </td>
                        <td data-cell="actions">
                          <div className="flex flex-wrap justify-end items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleRemoveWhitelist(entry.discordId)
                              }
                              disabled={
                                isSelf || busyId === `wl:${entry.discordId}`
                              }
                              title={
                                isSelf
                                  ? 'Cannot remove your own account'
                                  : undefined
                              }
                              className="hover:bg-(--danger-bg) disabled:opacity-50 px-2.5 py-1.5 border border-transparent hover:border-(--danger-line) rounded-md focus-visible:outline-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 font-medium text-(--muted) hover:text-(--danger) text-sm whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                            >
                              {busyId === `wl:${entry.discordId}`
                                ? 'Removing…'
                                : 'Remove user'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}

                {envWhitelist.length === 0 && whitelist.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-(--muted) text-sm">
                      No whitelisted users found.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="scope">
            <span>
              <strong className="font-semibold text-(--ink)">
                {stats.whitelistedUsers}
              </strong>{' '}
              {stats.whitelistedUsers === 1 ? 'account' : 'accounts'}{' '}
              whitelisted
            </span>
            <span>
              Env IDs come from{' '}
              <code className="font-mono text-(--ink)">
                DISCORD_ALLOWED_USER_IDS
              </code>
            </span>
          </div>
        </section>
      ) : null}
    </main>
  )
}
