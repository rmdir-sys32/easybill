"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { ArrowLeft, Storefront, User } from "@phosphor-icons/react"
import { LoginForm } from "@/components/login-form"

export default function LoginPage() {
  const [role, setRole] = useState<"customer" | "merchant">("customer")
  const [mode, setMode] = useState<"login" | "signup">("login")

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get("role") === "merchant" || params.get("next")?.startsWith("/merchant")) setRole("merchant")
    if (params.get("mode") === "signup") setMode("signup")
  }, [])

  return (
    <main className="grid min-h-svh bg-[var(--pistachio)] text-[var(--ink)] lg:grid-cols-[1fr_1.1fr]">
      <section className="flex min-h-svh min-w-0 flex-col p-3 sm:p-8 lg:p-10">
        <Link href="/" className="flex w-fit items-center gap-2 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]">
          <ArrowLeft aria-hidden="true" size={18} /> Back to EasyBill
        </Link>

        <div className="flex flex-1 items-start justify-center py-5 sm:items-center sm:py-10">
          <div className="w-full min-w-0 max-w-md rounded-2xl sm:rounded-[28px] bg-[var(--paper)] p-4 sm:p-6 shadow-[0_18px_55px_rgba(40,52,35,0.12)] sm:p-9">
            <Link href="/" className="text-lg font-semibold tracking-[-0.04em]">EasyBill</Link>
            <div className="mt-5 sm:mt-7">
              <h1 className="text-2xl font-semibold sm:text-3xl tracking-[-0.045em]">
                {mode === "login" ? "Welcome back" : "Create your account"}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-soft)]">
                {mode === "login"
                  ? "Sign in to continue with your EasyBill account."
                  : "Join EasyBill as a customer or a local shop merchant."}
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-1 rounded-2xl bg-[var(--pistachio)]/55 p-1 sm:gap-2 sm:p-1.5" aria-label="Choose account type">
              {([
                ["customer", "Customer", User],
                ["merchant", "Merchant", Storefront],
              ] as const).map(([value, label, Icon]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRole(value)}
                  aria-pressed={role === value}
                  className={`flex h-11 items-center justify-center gap-1 rounded-xl text-xs min-[320px]:text-sm sm:gap-2 font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] ${role === value ? "bg-[var(--baby-pink)] shadow-sm" : "hover:bg-white/70"}`}
                >
                  <Icon aria-hidden="true" size={18} /> {label}
                </button>
              ))}
            </div>

            <LoginForm role={role} mode={mode} />

            <p className="mt-6 text-center text-sm text-[var(--ink-soft)]">
              {mode === "login" ? "New to EasyBill?" : "Already have an account?"}{" "}
              <button
                type="button"
                onClick={() => setMode(mode === "login" ? "signup" : "login")}
                className="font-semibold text-[var(--ink)] underline decoration-[var(--almond)] decoration-2 underline-offset-4"
              >
                {mode === "login" ? "Create account" : "Sign in"}
              </button>
            </p>
            <p className="mt-5 text-center text-xs leading-relaxed text-[var(--ink-soft)]">
              Sign in to continue to your EasyBill workspace.
            </p>
          </div>
        </div>
      </section>

      <aside className="relative hidden overflow-hidden p-10 lg:flex lg:items-end">
        <div className="absolute inset-6 rounded-[32px] bg-[var(--baby-pink)]" />
        <div className="relative z-10 max-w-lg pb-8 pl-6">
          <p className="text-sm font-medium text-[var(--ink-soft)]">A simpler way to shop local</p>
          <p className="mt-3 text-4xl font-semibold leading-tight tracking-[-0.045em]">
            Your list, your local shop, one clear bill.
          </p>
          <div className="mt-8 flex items-center gap-3 text-sm text-[var(--ink-soft)]">
            <span className="size-3 rounded-full bg-[var(--almond)]" />
            Built for customers and neighborhood shops
          </div>
        </div>
      </aside>
    </main>
  )
}
