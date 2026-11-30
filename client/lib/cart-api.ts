export async function cartApi(path: string, options?: RequestInit) {
  const headers = new Headers(options?.headers)
  if (options?.method && options.method !== "GET") {
    const csrf = await fetch("/api/backend/auth/csrf", { cache: "no-store" })
    if (!csrf.ok) throw new Error("Session unavailable. Please sign in again.")
    headers.set("X-CSRF-Token", (await csrf.json()).csrf_token)
    headers.set("Content-Type", "application/json")
  }
  const response = await fetch(`/api/backend/carts/${path}`, { ...options, headers, cache: "no-store" })
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(typeof error.detail === "string" ? error.detail : "Cart could not be synced. Please try again.")
  }
  return response.json()
}
