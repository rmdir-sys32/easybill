"use client"

import { BillPayments } from "@/components/bill-payments"
import { CustomerBookkeeping } from "@/components/bookkeeping"
import { cartApi } from "@/lib/cart-api"
import Image from "next/image"
import { useEffect, useMemo, useRef, useState } from "react"
import { QRCodeSVG } from "qrcode.react"
import { SignOutButton } from "@/components/sign-out-button"
import {
  Bank,
  BookOpen,
  Check,
  Copy,
  MagnifyingGlass,
  Microphone,
  Minus,
  Money,
  Plus,
  QrCode,
  ShoppingBagOpen,
  Ticket,
  Trash,
  UserCircle,
} from "@phosphor-icons/react"

type Product = {
  id: number
  name: string
  detail: string
  price: number
  quantity: number
  image: string
}

const catalogue: Product[] = [
  {
    id: 1,
    name: "Everyday Milk",
    detail: "1 litre",
    price: 6200,
    quantity: 1,
    image:
      "https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=240&q=80",
  },
  {
    id: 2,
    name: "Sona Masoori Rice",
    detail: "1 kilogram",
    price: 7800,
    quantity: 1,
    image:
      "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=240&q=80",
  },
  {
    id: 3,
    name: "Whole Wheat Bread",
    detail: "400 grams",
    price: 4800,
    quantity: 1,
    image:
      "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=240&q=80",
  },
]

const paymentOptions = [
  { id: "upi", label: "UPI", icon: QrCode },
  { id: "cash", label: "Cash", icon: Money },
  { id: "pay_later", label: "Pay later", icon: BookOpen },
]

function money(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(paise / 100)
}

export default function CheckoutPage() {
  const [items, setItems] = useState(catalogue.slice(0, 2))
  const [query, setQuery] = useState("")
  const [coupon, setCoupon] = useState("")
  const [couponApplied, setCouponApplied] = useState(false)
  const [payment, setPayment] = useState("upi")
  const [cartToken, setCartToken] = useState("")
  const [cartReady, setCartReady] = useState(false)
  const [lifecycle, setLifecycle] = useState<"draft" | "awaiting_payment" | "paid">("draft")
  const [activeBillId, setActiveBillId] = useState<string | null>(null)
  const [startingTransaction, setStartingTransaction] = useState(false)
  const [transactionError, setTransactionError] = useState("")
  const [syncMessage, setSyncMessage] = useState("Loading cart...")
  const revisionRef = useRef(0)
  const savedRef = useRef("")
  const syncingRef = useRef(false)
  const [customerName, setCustomerName] = useState("")
  const [customerPhone, setCustomerPhone] = useState("")
  const [allowMerchantEdits, setAllowMerchantEdits] = useState(false)
  const [message, setMessage] = useState("")
  const [voiceOn, setVoiceOn] = useState(false)
  const [showQr, setShowQr] = useState(false)
  const [shareMessage, setShareMessage] = useState("")

  const snapshot = JSON.stringify({ items, payment, allowMerchantEdits, couponApplied })
  const snapshotRef = useRef(snapshot)
  snapshotRef.current = snapshot

  function loadCart(cart: any) {
    if (!cart) return
    setLifecycle(cart.lifecycle)
    setActiveBillId(cart.billId)
    setItems(cart.items)
    setCustomerName(cart.customerName)
    setCustomerPhone(cart.customerPhone)
    setPayment(cart.payment)
    setAllowMerchantEdits(cart.allowMerchantEdits)
    setCouponApplied(cart.couponApplied)
    setCartToken(cart.token)
    revisionRef.current = cart.revision
    savedRef.current = JSON.stringify({ items: cart.items, payment: cart.payment, allowMerchantEdits: cart.allowMerchantEdits, couponApplied: cart.couponApplied })
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([
      cartApi("mine"),
      fetch("/api/backend/auth/customer/me", { cache: "no-store" }).then(async (response) => {
        if (!response.ok) throw new Error("Could not load your account. Please sign in again.")
        return response.json()
      }),
    ]).then(([cart, account]) => {
      if (cancelled) return
      loadCart(cart)
      setCustomerName(account.name)
      setCustomerPhone(account.phone || "")
      setCartReady(true)
      setSyncMessage(cart ? "Cart synced" : "Saving your cart...")
    }).catch((error) => { if (!cancelled) setSyncMessage(error.message) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!cartReady) return
    let stopped = false
    async function sync() {
      if (syncingRef.current) return
      syncingRef.current = true
      try {
        const current = snapshotRef.current
        if (current !== savedRef.current) {
          setSyncMessage("Saving cart...")
          const cart = await cartApi("mine", { method: "PUT", body: JSON.stringify({ ...JSON.parse(current), revision: revisionRef.current }) })
          savedRef.current = current
          revisionRef.current = cart.revision
          setCartToken(cart.token)
          if (!stopped) setSyncMessage("Cart synced")
        } else {
          const cart = await cartApi("mine")
          if (!stopped && snapshotRef.current === savedRef.current && cart && cart.revision !== revisionRef.current) loadCart(cart)
        }
      } catch (error) {
        if (!stopped) {
          setSyncMessage(error instanceof Error ? error.message : "Cart sync failed")
          try {
            const remote = await cartApi("mine")
            if (remote && remote.lifecycle !== "draft") loadCart(remote)
          } catch { /* Keep the existing error visible until the next sync. */ }
        }
      } finally { syncingRef.current = false }
    }
    void sync()
    const timer = window.setInterval(sync, 1000)
    return () => { stopped = true; window.clearInterval(timer) }
  }, [cartReady])

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [items]
  )
  const discount = couponApplied ? Math.min(2000, subtotal) : 0
  const total = subtotal - discount
  const shareUrl = cartToken ? `${process.env.NEXT_PUBLIC_APP_URL || (typeof window !== "undefined" ? window.location.origin : "")}/merchant#cart=${cartToken}` : ""

  async function newTransaction() {
    setStartingTransaction(true)
    setTransactionError("")
    try {
      const cart = await cartApi("mine/new-transaction", { method: "POST", body: JSON.stringify({ billId: activeBillId }) })
      loadCart(cart)
      setShowQr(false)
      setCoupon("")
      setQuery("")
      setVoiceOn(false)
      setShareMessage("")
      setMessage("")
      setSyncMessage("Cart synced")
    } catch (error) { setTransactionError(error instanceof Error ? error.message : "Could not start a new transaction") }
    finally { setStartingTransaction(false) }
  }

  async function cancelTransaction() {
    if (!activeBillId) return
    setStartingTransaction(true)
    setTransactionError("")
    try {
      const cart = await cartApi("mine/reopen-transaction", { method: "POST", body: JSON.stringify({ billId: activeBillId }) })
      loadCart(cart)
      setShowQr(false)
      setTransactionError("")
      setMessage("Transaction cancelled. You can edit your cart.")
    } catch (error) { setTransactionError(error instanceof Error ? error.message : "Could not return to the cart") }
    finally { setStartingTransaction(false) }
  }

  async function copyQrLink() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setShareMessage("QR link copied. Paste it into the merchant portal.")
    } catch {
      setShareMessage("Select and copy the link below, then paste it into the merchant portal.")
    }
  }

  function addItem() {
    const term = query.trim().toLowerCase()
    if (!term) {
      setMessage("Type a product name first.")
      return
    }

    const match = catalogue.find(
      (product) =>
        product.name.toLowerCase().includes(term) ||
        product.detail.toLowerCase().includes(term)
    )

    if (!match) {
      setMessage("No demo catalogue match. Try milk, rice, or bread.")
      return
    }

    setItems((current) => {
      const existing = current.find((item) => item.id === match.id)
      return existing
        ? current.map((item) =>
            item.id === match.id
              ? { ...item, quantity: item.quantity + 1 }
              : item
          )
        : [...current, { ...match, quantity: 1 }]
    })
    setQuery("")
    setMessage(`${match.name} added.`)
  }

  function changeQuantity(id: number, amount: number) {
    setItems((current) =>
      current
        .map((item) =>
          item.id === id
            ? { ...item, quantity: Math.max(0, item.quantity + amount) }
            : item
        )
        .filter((item) => item.quantity > 0)
    )
  }

  function applyCoupon() {
    const valid = coupon.trim().toUpperCase() === "EASY20"
    setCouponApplied(valid)
    setMessage(valid ? "EASY20 applied. You saved ₹20." : "Coupon not found.")
  }

  function toggleVoice() {
    setVoiceOn((current) => !current)
    setMessage(
      voiceOn
        ? "Voice mode stopped."
        : "Voice mode ready. Speak through Wispr Flow or type below."
    )
  }

  const customerAccount = <section aria-label="Customer information" className="mb-5 flex items-center gap-3 rounded-2xl bg-white/70 p-3 sm:p-4">
    <UserCircle aria-hidden="true" className="shrink-0 text-[var(--ink-soft)]" size={34} weight="regular" />
    <div className="min-w-0">
      <p className="text-xs text-[var(--ink-soft)]">Customer</p>
      <p className="mt-1 break-words text-xs font-semibold sm:text-sm">{customerName || "Loading account..."}</p>
      <p className="mt-1 text-xs text-[var(--ink-soft)] sm:text-sm">{customerPhone || "No phone number on this account"}</p>
    </div>
  </section>

  if (!cartReady || lifecycle !== "draft") {
    return <main className="min-h-svh bg-[var(--pistachio)] px-3 py-5 text-[var(--ink)] sm:px-6 sm:py-9">
      <div className="mx-auto w-full max-w-2xl">
        <header className="mb-6 flex items-center justify-between gap-3"><h1 className="text-xl font-semibold">EasyBill</h1><SignOutButton role="customer" /></header>
        {customerAccount}
        {!cartReady ? <p role="status">{syncMessage}</p> : <>
          <BillPayments role="customer" activeBillId={activeBillId} />
          <CustomerBookkeeping />
          {lifecycle === "awaiting_payment" && <button type="button" onClick={cancelTransaction} disabled={startingTransaction} className="mt-5 flex min-h-12 w-full items-center justify-center rounded-xl bg-[var(--almond)] px-4 py-3 font-semibold disabled:opacity-50">{startingTransaction ? "Cancelling..." : "Cancel transaction & return to cart"}</button>}
          {lifecycle === "paid" && <button type="button" onClick={newTransaction} disabled={startingTransaction} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--almond)] px-4 py-3 font-semibold disabled:opacity-50"><Plus aria-hidden="true" size={20} />{startingTransaction ? "Starting..." : "New transaction"}</button>}
          <p role="status" className="mt-3 text-sm text-[var(--ink-soft)]">{transactionError}</p>
        </>}
      </div>
    </main>
  }

  return (
    <main className="min-h-svh bg-[var(--pistachio)] px-2 py-3 text-[var(--ink)] min-[360px]:px-4 sm:px-6 sm:py-9">
      <div className="mx-auto w-full max-w-2xl overflow-hidden rounded-[28px] bg-[var(--paper)] shadow-[0_18px_55px_rgba(40,52,35,0.14)]">
        <header className="flex items-center justify-between gap-2 px-3 pb-4 pt-6 min-[360px]:px-5 sm:px-8 sm:pt-8">
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold tracking-[-0.03em] min-[400px]:text-xl sm:text-2xl">EasyBill</h1>
            <p className="mt-1 text-[11px] text-[var(--ink-soft)] min-[400px]:text-xs sm:text-sm">
              Review your cart before billing
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <SignOutButton role="customer" />
            <div className="hidden size-11 items-center justify-center rounded-full bg-[var(--baby-pink)] min-[420px]:flex">
              <ShoppingBagOpen aria-hidden="true" size={22} weight="bold" />
            </div>
          </div>
        </header>

        {customerAccount}

        <section aria-label="Add items" className="px-3 min-[360px]:px-5 pb-6 sm:px-8">
          <div className="flex items-center gap-2">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Search the demo catalogue</span>
              <MagnifyingGlass
                aria-hidden="true"
                className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--ink-soft)]"
                size={20}
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && addItem()}
                placeholder="Search items"
                className="h-12 w-full rounded-2xl bg-white py-3 pl-11 pr-4 text-xs min-[400px]:text-sm outline-none ring-1 ring-black/5 transition focus:ring-2 focus:ring-[var(--ink)]"
              />
            </label>
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={voiceOn ? "Stop voice mode" : "Start voice mode"}
              aria-pressed={voiceOn}
              className={`flex size-12 shrink-0 items-center justify-center rounded-2xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2 ${
                voiceOn
                  ? "bg-[var(--baby-pink)]"
                  : "bg-white hover:bg-[var(--baby-pink)]"
              }`}
            >
              <Microphone aria-hidden="true" size={21} weight="bold" />
            </button>
            <button
              type="button"
              onClick={addItem}
              aria-label="Add item to cart"
              className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--almond)] transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2"
            >
              <Plus aria-hidden="true" size={22} weight="bold" />
            </button>
          </div>
          <p aria-live="polite" className="mt-2 min-h-5 px-1 text-xs text-[var(--ink-soft)]">
              {message ? `${message} · ${syncMessage}` : syncMessage}
          </p>
        </section>

        <section className="bg-white px-3 min-[360px]:px-5 py-6 sm:px-8" aria-labelledby="cart-title">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h2 id="cart-title" className="text-base font-semibold tracking-[-0.02em] sm:text-lg">
                Your cart
              </h2>
              <p className="text-xs text-[var(--ink-soft)] sm:text-sm">
                {items.length} {items.length === 1 ? "item" : "items"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowQr((current) => !current)}
              disabled={!cartReady || items.length === 0}
              aria-expanded={showQr}
              aria-controls="cart-share-qr"
              aria-label={showQr ? "Hide shopping list QR code" : "Show shopping list QR code"}
              title={showQr ? "Hide QR code" : "Show QR code"}
              className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[var(--almond)] transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] disabled:opacity-50"
            >
              <QrCode aria-hidden="true" size={22} weight={showQr ? "fill" : "regular"} />
            </button>
          </div>

          {showQr && items.length > 0 && cartToken && (
            <div
              id="cart-share-qr"
              className="mb-5 flex flex-col items-center py-5 text-center"
            >
              <QRCodeSVG
                value={shareUrl}
                size={208}
                className="h-auto max-w-full"
                level="M"
                bgColor="#ffffff"
                fgColor="#20261e"
                title="QR code for this shopping list"
              />
              <p className="mt-3 text-sm font-medium">Scan to add this customer bill</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-[var(--ink-soft)]">
                One link for this cart. Items and edit permission update automatically.
              </p>
              <button type="button" onClick={copyQrLink} className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--almond)] px-4 text-sm font-semibold hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]">
                <Copy aria-hidden="true" size={18} /> Copy QR link
              </button>
              <label className="mt-3 w-full max-w-sm text-left text-xs text-[var(--ink-soft)]">
                Customer QR link
                <input readOnly value={shareUrl} onFocus={(event) => event.target.select()} className="mt-1 h-10 w-full rounded-xl bg-[var(--pistachio)]/40 px-3 text-xs outline-none focus:ring-2 focus:ring-[var(--ink)]" />
              </label>
              <p role="status" className="mt-2 max-w-sm text-xs text-[var(--ink-soft)]">{shareMessage}</p>
              <label className="mt-4 flex max-w-sm items-start gap-3 rounded-2xl bg-[var(--pistachio)]/60 p-4 text-left">
                <input type="checkbox" checked={allowMerchantEdits} onChange={(event) => setAllowMerchantEdits(event.target.checked)} className="mt-1 size-4 accent-[var(--ink)]" />
                <span>
                  <span className="block text-sm font-semibold">Allow the merchant to edit this list</span>
                  <span className="mt-1 block text-xs leading-relaxed text-[var(--ink-soft)]">Off by default. The merchant can only adjust items when you turn this on.</span>
                </span>
              </label>
            </div>
          )}

          <div className="divide-y divide-black/8">
            {items.map((item) => (
              <article key={item.id} className="flex gap-2 py-4 min-[360px]:gap-4 first:pt-0 last:pb-0">
                <Image
                  src={item.image}
                  alt={item.name}
                  width={88}
                  height={88}
                  className="size-12 shrink-0 min-[360px]:size-[76px] rounded-2xl object-cover sm:size-[88px]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold leading-snug sm:text-base">{item.name}</h3>
                      <p className="mt-1 text-xs text-[var(--ink-soft)] sm:text-sm">{item.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}
                      aria-label={`Remove ${item.name}`}
                      className="rounded-full p-2 text-[var(--ink-soft)] hover:bg-[var(--baby-pink)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]"
                    >
                      <Trash aria-hidden="true" size={18} />
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center rounded-full bg-[var(--pistachio)] p-1">
                      <button
                        type="button"
                        onClick={() => changeQuantity(item.id, -1)}
                        aria-label={`Decrease ${item.name} quantity`}
                        className="flex size-8 items-center justify-center rounded-full bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]"
                      >
                        <Minus aria-hidden="true" size={15} weight="bold" />
                      </button>
                      <span className="min-w-9 text-center text-sm font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => changeQuantity(item.id, 1)}
                        aria-label={`Increase ${item.name} quantity`}
                        className="flex size-8 items-center justify-center rounded-full bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]"
                      >
                        <Plus aria-hidden="true" size={15} weight="bold" />
                      </button>
                    </div>
                    <strong className="tabular-nums">{money(item.price * item.quantity)}</strong>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {items.length === 0 && (
            <div className="py-10 text-center">
              <ShoppingBagOpen className="mx-auto text-[var(--ink-soft)]" size={36} />
              <p className="mt-3 font-medium">Your cart is empty</p>
              <p className="mt-1 text-sm text-[var(--ink-soft)]">Search above to add an item.</p>
            </div>
          )}
        </section>

        <div className="px-3 min-[360px]:px-5 sm:px-8">
          <CustomerBookkeeping />
        </div>

        <section className="space-y-5 bg-[var(--baby-pink)] px-3 min-[360px]:px-5 py-6 sm:px-8" aria-labelledby="bill-title">
          <div>
            <h2 id="bill-title" className="text-lg font-semibold tracking-[-0.02em]">Bill total</h2>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between text-[var(--ink-soft)]">
                <span>Cart value</span>
                <span className="tabular-nums">{money(subtotal)}</span>
              </div>
              {couponApplied && (
                <div className="flex justify-between text-[var(--ink-soft)]">
                  <span>Coupon</span>
                  <span className="tabular-nums">−{money(discount)}</span>
                </div>
              )}
              <div className="flex items-end justify-between border-t border-black/10 pt-3">
                <span className="font-medium">Total cart value</span>
                <strong className="text-2xl tracking-[-0.03em] tabular-nums">{money(total)}</strong>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="coupon" className="mb-2 flex items-center gap-2 text-sm font-medium">
              <Ticket aria-hidden="true" size={18} />
              Apply a coupon
            </label>
            <div className="flex gap-2">
              <input
                id="coupon"
                value={coupon}
                onChange={(event) => setCoupon(event.target.value)}
                placeholder="Try EASY20"
                className="h-11 min-w-0 flex-1 rounded-xl bg-white px-4 text-sm uppercase outline-none ring-1 ring-black/5 focus:ring-2 focus:ring-[var(--ink)]"
              />
              <button
                type="button"
                onClick={applyCoupon}
                className="h-11 rounded-xl bg-white px-4 text-sm font-semibold transition hover:bg-[var(--pistachio)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]"
              >
                Apply
              </button>
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
              <Bank aria-hidden="true" size={18} />
              Payment method
            </legend>
            <div className="grid grid-cols-3 gap-1 min-[360px]:gap-2">
              {paymentOptions.map((option) => {
                const Icon = option.icon
                const selected = payment === option.id
                return (
                  <button
                    type="button"
                    key={option.id}
                    onClick={() => setPayment(option.id)}
                    aria-pressed={selected}
                    className={`relative flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl px-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] ${
                      selected ? "bg-[var(--pistachio)]" : "bg-white hover:bg-white/75"
                    }`}
                  >
                    {selected && (
                      <Check
                        aria-hidden="true"
                        className="absolute right-2 top-2"
                        size={15}
                        weight="bold"
                      />
                    )}
                    <Icon aria-hidden="true" size={22} weight={selected ? "fill" : "regular"} />
                    {option.label}
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-xs text-[var(--ink-soft)]">
              {payment === "pay_later"
                ? "Adds the finalized bill to this shop’s balance. Agree on repayment with the shopkeeper."
                : "Selection records your preference. It does not confirm payment."}
            </p>
          </fieldset>

          <button
            type="button"
            disabled={!cartReady || items.length === 0}
            onClick={() => { setShowQr(true); document.getElementById("cart-title")?.scrollIntoView({ behavior: "smooth", block: "start" }) }}
            className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--almond)] px-3 min-[360px]:px-5 font-semibold transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--baby-pink)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Show cart QR
            <Check aria-hidden="true" size={19} weight="bold" />
          </button>

        </section>
      </div>
    </main>
  )
}
