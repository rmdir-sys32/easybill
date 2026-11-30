export type Bill = {
  id: string
  cartGeneration: number
  cartId: string
  customerName: string
  customerPhone: string
  shopName: string
  merchantName: string
  shopPhone?: string
  upiId: string
  items: { id: number; name: string; detail: string; price: number; quantity: number; image?: string }[]
  total: number
  subtotal: number
  discount: number
  paymentMethod: "cash" | "upi" | "pay_later"
  status: "unpaid" | "partially_paid" | "merchant_confirmed" | "cancelled"
  paidAmount: number
  remainingBalance: number
  confirmedAt: string | null
  confirmedBy: number | null
  createdAt: string
}

export async function billingApi(path: string, options?: RequestInit) {
  const headers = new Headers(options?.headers)
  if (options?.method && options.method !== "GET") {
    const csrf = await fetch("/api/backend/auth/csrf", { cache: "no-store" })
    if (!csrf.ok) throw new Error("Please sign in again to continue.")
    headers.set("X-CSRF-Token", (await csrf.json()).csrf_token)
    headers.set("Content-Type", "application/json")
  }
  const response = await fetch(`/api/backend/${path}`, { ...options, headers, cache: "no-store" })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not update this bill. Please try again.")
  return data
}

export function billMoney(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100)
}
