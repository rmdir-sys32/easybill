"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { SignOut } from "@phosphor-icons/react"

export function SignOutButton({ role }: { role: "customer" | "merchant" }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function signOut() {
    setBusy(true)
    try {
      const csrfResponse = await fetch("/api/backend/auth/csrf", { cache: "no-store" })
      const { csrf_token: csrfToken } = await csrfResponse.json()
      const path = role === "customer" ? "auth/customer/signout" : "auth/signout"
      const response = await fetch(`/api/backend/${path}`, {
        method: "POST",
        headers: { "X-CSRF-Token": csrfToken },
      })
      if (!response.ok) throw new Error("Sign out failed. Please try again.")
      router.replace("/login")
      router.refresh()
    } catch {
      setBusy(false)
    }
  }

  return (
    <button type="button" onClick={signOut} disabled={busy} aria-label="Sign out"
      className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-white/80 px-3 text-sm font-medium hover:bg-[var(--baby-pink)] disabled:opacity-60">
      <SignOut aria-hidden="true" size={18} /> {busy ? "Signing out…" : "Sign out"}
    </button>
  )
}
