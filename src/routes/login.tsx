import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { getSessionFn } from '#/lib/auth-fns'

const ERROR_MESSAGES: Record<string, string> = {
  denied: 'Discord sign-in was cancelled.',
  invalid_state: 'Sign-in session expired or did not match. Try again.',
  not_allowed:
    'This Discord account is not whitelisted. Ask an admin to add your Discord user ID or set DISCORD_ALLOWED_USER_IDS.',
  config:
    'Discord OAuth is not configured yet. Set DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, and SESSION_SECRET.',
  oauth_failed: 'Could not complete sign-in with Discord. Try again.',
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { error?: string } => ({
    error: typeof search.error === 'string' ? search.error : undefined,
  }),
  beforeLoad: async () => {
    const session = await getSessionFn()
    if (session) {
      throw redirect({ to: '/admin', search: { tab: 'dashboard' } })
    }
  },
  component: LoginPage,
})

function LoginPage() {
  const { error } = Route.useSearch()
  const message = error ? ERROR_MESSAGES[error] : undefined

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-start justify-center px-5 py-16">
      <h1 className="ts-title text-3xl text-[var(--ink)]">
        Sign in to maaii.de
      </h1>
      <p className="mt-2 text-[0.96875rem] text-[var(--muted)]">
        Use a whitelisted Discord account to manage links, API keys, and access.
      </p>

      {message ? (
        <p
          role="alert"
          className="mt-5 w-full rounded-md border border-[var(--danger-line)] bg-[var(--danger-bg)] px-4 py-2.5 text-sm text-[var(--danger)]"
        >
          {message}
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <a href="/auth/discord" className="ts-button">
          Sign in with Discord
        </a>
        <Link
          to="/"
          className="text-sm font-medium text-[var(--muted)] underline decoration-[var(--line)] underline-offset-4 hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
        >
          Back to home
        </Link>
      </div>
    </main>
  )
}
