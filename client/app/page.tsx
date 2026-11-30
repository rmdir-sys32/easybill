import Link from "next/link"
import { ArrowRight, Storefront, User } from "@phosphor-icons/react/dist/ssr"

const demoAccounts = [
  { role: "Merchant", email: "merchant@easybill.demo", password: "EasyBill123!", icon: Storefront },
  { role: "Customer", email: "customer@easybill.demo", password: "EasyBill123!", icon: User },
]
const showDemoAccounts = process.env.NODE_ENV === "development"

export default function HomePage() {
  return (
    <main className="min-h-svh bg-[var(--pistachio)] px-3 py-5 sm:px-5 sm:py-10 text-[var(--ink)] sm:px-8">
      <div className="mx-auto flex min-h-[calc(100svh-2.5rem)] sm:min-h-[calc(100svh-5rem)] w-full max-w-5xl flex-col justify-between">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="text-xl font-semibold tracking-[-0.04em]">EasyBill</Link>
          <span className="hidden rounded-full bg-white/70 px-3 py-1.5 text-xs sm:block font-medium">Local shopping, a little simpler</span>
        </header>

        <section className="grid items-center gap-6 py-8 sm:gap-10 sm:py-16 md:grid-cols-[1.05fr_0.95fr] md:gap-16">
          <div>
            <h1 className="max-w-xl text-3xl font-semibold min-[360px]:text-4xl sm:text-5xl leading-[1.04] tracking-[-0.055em] sm:text-6xl">
              Your shopping list, ready for the counter.
            </h1>
            <p className="mt-4 max-w-lg text-base sm:text-lg leading-relaxed text-[var(--ink-soft)]">
              EasyBill helps local shops turn everyday shopping into a clear, simple bill.
            </p>
            <Link
              href="/login"
              className="mt-8 inline-flex h-12 items-center gap-3 rounded-2xl bg-[var(--almond)] px-5 font-semibold transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--pistachio)]"
            >
              Sign in to continue <ArrowRight aria-hidden="true" size={19} weight="bold" />
            </Link>
          </div>

          <div className="min-w-0 rounded-2xl bg-[var(--paper)] p-4 sm:rounded-[28px] sm:p-5 shadow-[0_18px_55px_rgba(40,52,35,0.12)] sm:p-7">
            <h2 className="text-xl font-semibold tracking-[-0.03em]">Welcome to EasyBill</h2>
            <p className="mt-1 text-sm text-[var(--ink-soft)]">Choose how you want to continue.</p>

            {showDemoAccounts && <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {demoAccounts.map(({ role, email, password, icon: Icon }) => (
                <article key={role} className="rounded-2xl bg-[var(--pistachio)]/65 p-4">
                  <div className="flex items-center gap-2 font-semibold">
                    <Icon aria-hidden="true" size={20} weight="bold" /> {role}
                  </div>
                  <p className="mt-3 text-xs text-[var(--ink-soft)]">Demo sign in</p>
                  <p className="mt-1 break-all text-sm font-medium">{email}</p>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">{password}</p>
                  <Link
                    href={`/login?role=${role.toLowerCase()}`}
                    className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--almond)] px-3 text-sm font-semibold transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]"
                  >
                    Sign in as {role.toLowerCase()} <ArrowRight aria-hidden="true" size={16} />
                  </Link>
                </article>
              ))}
            </div>}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-4 text-sm">
              <span className="text-[var(--ink-soft)]">New to EasyBill?</span>
              <div className="grid w-full gap-2 min-[420px]:grid-cols-2 sm:flex sm:w-auto">
                <Link className="rounded-full bg-[var(--baby-pink)] px-3 py-2 font-medium hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]" href="/login?role=merchant&mode=signup">Register as merchant</Link>
                <Link className="rounded-full bg-[var(--baby-pink)] px-3 py-2 font-medium hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]" href="/login?role=customer&mode=signup">Register as customer</Link>
              </div>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[var(--ink-soft)]">
              {showDemoAccounts ? "Sample accounts are for local development only." : "Create an account or sign in to continue."}
            </p>
          </div>
        </section>

        <footer className="pb-2 text-xs text-[var(--ink-soft)]">EasyBill · A clearer bill for every local shop.</footer>
      </div>
    </main>
  )
}
