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
    <main className="flex flex-col justify-center items-start mx-auto px-5 py-16 max-w-md min-h-screen">
      <h1 className="ts-title text-3xl text-(--ink)">Sign in to maaii.de</h1>
      <p className="mt-2 text-[0.96875rem] text-(--muted)">
        Use a whitelisted Discord account to manage links, API keys, and access.
      </p>

      {message ? (
        <p
          role="alert"
          className="mt-5 w-full rounded-md border border-(--danger-line) bg-(--danger-bg) px-4 py-2.5 text-sm text-(--danger)"
        >
          {message}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-4 mt-6">
        <a href="/auth/discord" className="ts-button">
          Sign in with Discord
        </a>
        <Link
          to="/"
          className="text-sm font-medium text-(--muted) underline decoration-(--line) underline-offset-4 hover:text-(--ink) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ink)"
        >
          Back to home
        </Link>
      </div>
    </main>
  )
}
