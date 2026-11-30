"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

type LoginFormProps = React.ComponentProps<"form"> & {
  role: "customer" | "merchant"
  mode: "login" | "signup"
}

const demoAccounts = {
  customer: { email: "customer@easybill.demo", password: "EasyBill123!" },
  merchant: { email: "merchant@easybill.demo", password: "EasyBill123!" },
}
export function LoginForm({ role, mode, className, ...props }: LoginFormProps) {
  const router = useRouter()
  const [email, setEmail] = useState(demoAccounts[role].email)
  const [password, setPassword] = useState(demoAccounts[role].password)
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [shopName, setShopName] = useState("")
  const [upiId, setUpiId] = useState("")
  const [message, setMessage] = useState("")
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setEmail(mode === "login" ? demoAccounts[role].email : "")
    setPassword(mode === "login" ? demoAccounts[role].password : "")
    setMessage("")
  }, [role, mode])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setMessage("")
    const authPath = role === "customer" ? "auth/customer" : "auth"
    const next = new URLSearchParams(window.location.search).get("next")
    const destination = next?.startsWith("/") && !next.startsWith("//")
      ? next
      : role === "customer" ? "/checkout" : "/merchant"
    try {
      const csrfResponse = await fetch("/api/backend/auth/csrf", { cache: "no-store" })
      if (!csrfResponse.ok) throw new Error("Could not start a secure sign-in. Try again.")
      const { csrf_token: csrfToken } = await csrfResponse.json()
      const response = await fetch(`/api/backend/${authPath}/${mode === "login" ? "signin" : "signup"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify(mode === "login"
          ? { email, password }
          : { email, password, name, phone, upi_id: upiId.trim(), ...(role === "merchant" ? { shop_name: shopName } : {}) }),
      })
      const result = await response.json()
      if (!response.ok) {
        if (Array.isArray(result.detail) && result.detail.some((issue: { loc?: string[] }) => issue.loc?.includes("upi_id"))) {
          throw new Error("Enter a UPI ID in the format yourshop@bank, or leave it blank.")
        }
        if (Array.isArray(result.detail)) {
          const validationMessage = result.detail
            .map((issue: { msg?: string }) => issue.msg)
            .filter(Boolean)
            .join(" ")
          if (validationMessage) throw new Error(validationMessage)
        }
        throw new Error(typeof result.detail === "string" ? result.detail : "Check your account details and try again.")
      }
      router.replace(destination)
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to reach EasyBill. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className={`mt-6 flex flex-col gap-4 ${className ?? ""}`} onSubmit={submit} {...props}>
      <FieldGroup className="gap-4">
        {mode === "signup" && (
          <Field>
            <FieldLabel htmlFor="name">{role === "merchant" ? "Your name" : "Full name"}</FieldLabel>
            <Input id="name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required placeholder="Your name" className="h-11 rounded-xl bg-white" />
          </Field>
        )}
        {mode === "signup" && (
          <Field>
            <FieldLabel htmlFor="phone">Phone number</FieldLabel>
            <Input id="phone" type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} required minLength={7} maxLength={30} placeholder="Your phone number" className="h-11 rounded-xl bg-white" />
          </Field>
        )}
        {mode === "signup" && role === "customer" && (
          <Field>
            <FieldLabel htmlFor="upi-id">UPI ID (optional)</FieldLabel>
            <Input id="upi-id" value={upiId} onChange={(event) => setUpiId(event.target.value)} maxLength={320} autoCapitalize="none" spellCheck={false} placeholder="yourname@bank" className="h-11 rounded-xl bg-white" />
          </Field>
        )}
        {mode === "signup" && role === "merchant" && (
          <>
            <Field>
              <FieldLabel htmlFor="shop-name">Shop name</FieldLabel>
              <Input id="shop-name" autoComplete="organization" value={shopName} onChange={(event) => setShopName(event.target.value)} required maxLength={120} placeholder="Your local shop" className="h-11 rounded-xl bg-white" />
            </Field>
            <Field>
              <FieldLabel htmlFor="upi-id">UPI ID (optional)</FieldLabel>
              <Input id="upi-id" value={upiId} onChange={(event) => setUpiId(event.target.value)} maxLength={320} autoCapitalize="none" spellCheck={false} aria-describedby="upi-help" placeholder="yourshop@bank" className="h-11 rounded-xl bg-white" />
              <FieldDescription id="upi-help">Leave this blank for cash only. You can add a UPI ID later in payment settings.</FieldDescription>
            </Field>
          </>
        )}
        <Field>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="you@example.com" className="h-11 rounded-xl bg-white" />
        </Field>
        <Field>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input id="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={mode === "signup" ? 12 : undefined} placeholder="Enter your password" className="h-11 rounded-xl bg-white" />
          {mode === "signup" && <FieldDescription>Use at least 12 characters.</FieldDescription>}
        </Field>
        {message && <p role="status" className="rounded-xl bg-[var(--baby-pink)]/70 px-3 py-2 text-sm leading-relaxed">{message}</p>}
        <Button type="submit" disabled={submitting} className="h-11 rounded-xl bg-[var(--almond)] text-[var(--ink)] hover:bg-[var(--almond)]/85">
          {submitting ? "Please wait…" : mode === "login" ? "Sign in" : role === "merchant" ? "Create merchant account" : "Create customer account"}
        </Button>
      </FieldGroup>
      {mode === "login" && (
        <Field>
          <FieldDescription className="break-words text-center">
              Demo credentials: {demoAccounts[role].email} · {demoAccounts[role].password}
          </FieldDescription>
        </Field>
      )}
    </form>
  )
}
