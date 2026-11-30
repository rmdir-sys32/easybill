"use client"

import { BillPayments, FinalizeBillButton } from "@/components/bill-payments"
import { MerchantBookkeeping } from "@/components/bookkeeping"
import { cartApi } from "@/lib/cart-api"
import { billingApi } from "@/lib/billing-api"
import { BillItems, type BillLineItem } from "@/components/bill-items"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowLeft, Camera, CaretDown, ClipboardText, Trash, UserCircle, X } from "@phosphor-icons/react"
import { SignOutButton } from "@/components/sign-out-button"

type MerchantItem = BillLineItem
type CustomerOrder = {
  id: string
  token: string
  revision: number
  generation: number
  lifecycle: "draft" | "awaiting_payment" | "paid"
  customerName: string
  customerPhone: string
  items: MerchantItem[]
  total: number
  payment: string
  allowMerchantEdits: boolean
}

const STORAGE_KEY = "easybill-merchant-orders"
const paymentNames: Record<string, string> = { upi: "UPI", cash: "Cash", card: "Card", pay_later: "Pay later · shop credit" }

function formatMoney(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100)
}

function parseToken(source: string) {
  try {
    const url = new URL(source.trim())
    const token = new URLSearchParams(url.hash.slice(1)).get("cart")
    return token && /^[A-Za-z0-9_-]{40,64}$/.test(token) ? token : null
  } catch { return null }
}

export default function MerchantPage() {
  const [orders, setOrders] = useState<CustomerOrder[]>([])
  const [shopName, setShopName] = useState("")
  const pendingOrders = orders.filter((order) => order.lifecycle === "draft")
  const [source, setSource] = useState("")
  const [pasteOpen, setPasteOpen] = useState(false)
  const [notice, setNotice] = useState("")
  const [activeOrder, setActiveOrder] = useState<string | null>(null)
  const [cameraOn, setCameraOn] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const detectorRef = useRef<{ detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } | null>(null)

  const [tokens, setTokens] = useState<string[]>([])

  useEffect(() => {
    billingApi("merchant/settings").then((settings) => setShopName(settings.shopName || "")).catch(() => {})
  }, [])

  const addOrder = useCallback(async (raw: string) => {
    const token = parseToken(raw)
    if (!token) { setNotice("That QR does not contain a valid EasyBill cart link."); return }
    try {
      const cart = await cartApi(`shared/${token}`)
      setOrders((current) => [cart, ...current.filter((order) => order.token !== token)])
      setTokens((current) => {
        const next = [...new Set([token, ...current])]
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        return next
      })
      setActiveOrder(cart.id)
      setNotice("")
      setSource("")
      window.history.replaceState(null, "", window.location.pathname)
    } catch (error) { setNotice(error instanceof Error ? error.message : "Cart could not be opened.") }
  }, [])

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]")
      if (Array.isArray(saved)) setTokens(saved.filter((value) => typeof value === "string"))
    } catch { localStorage.removeItem(STORAGE_KEY) }
    if (window.location.hash) void addOrder(window.location.href)
  }, [addOrder])

  useEffect(() => {
    let stopped = false
    let busy = false
    async function refresh() {
      if (busy) return
      busy = true
      try {
        const latest = await Promise.all(tokens.map((token) => cartApi(`shared/${token}`)))
        if (!stopped) setOrders(latest)
      } catch (error) { if (!stopped) setNotice(error instanceof Error ? error.message : "Cart refresh failed") }
      finally { busy = false }
    }
    void refresh()
    const timer = window.setInterval(refresh, 1000)
    return () => { stopped = true; window.clearInterval(timer) }
  }, [tokens])

  useEffect(() => {
    if (!cameraOn) return
    let stopped = false
    async function startScanner() {
      try {
        const Detector = (window as Window & { BarcodeDetector?: new (options?: { formats: string[] }) => { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector
        if (!Detector) {
          setNotice("QR scanning is unavailable in this browser. Paste the QR link below instead.")
          setCameraOn(false)
          return
        }
        detectorRef.current = new Detector({ formats: ["qr_code"] })
        streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
        if (!videoRef.current || stopped) return
        videoRef.current.srcObject = streamRef.current
        await videoRef.current.play()
        const scan = async () => {
          if (stopped || !videoRef.current || !detectorRef.current) return
          try {
            const [result] = await detectorRef.current.detect(videoRef.current)
            if (result) {
              addOrder(result.rawValue)
              setCameraOn(false)
              return
            }
          } catch { /* Keep the preview active while the camera warms up. */ }
          window.setTimeout(scan, 250)
        }
        void scan()
      } catch {
        setNotice("Camera access failed. Allow camera access or paste the QR link below.")
        setCameraOn(false)
      }
    }
    void startScanner()
    return () => {
      stopped = true
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      if (videoRef.current) videoRef.current.srcObject = null
    }
  }, [cameraOn, addOrder])

  async function updateQuantity(orderId: string, itemId: number, change: number) {
    const order = orders.find((entry) => entry.id === orderId)
    if (!order?.allowMerchantEdits) return
    try {
      const updated = await cartApi(`shared/${order.token}/quantity`, { method: "PATCH", body: JSON.stringify({ itemId, change, revision: order.revision }) })
      setOrders((current) => current.map((entry) => entry.id === orderId ? updated : entry))
    } catch (error) { setNotice(error instanceof Error ? error.message : "Cart update failed") }
  }

  function removeOrder(orderId: string) {
    const token = orders.find((order) => order.id === orderId)?.token
    setTokens((current) => {
      const next = current.filter((entry) => entry !== token)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      return next
    })
    setOrders((current) => current.filter((order) => order.id !== orderId))
    if (activeOrder === orderId) setActiveOrder(null)
  }

  return (
    <main className="min-h-svh bg-[var(--pistachio)] px-3 py-4 text-[var(--ink)] sm:px-7 sm:py-8">
      <div className="mx-auto w-full min-w-0 max-w-6xl">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-40">
            <Link href="/" className="inline-flex items-center gap-2 text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"><ArrowLeft size={17} /> EasyBill home</Link>
            <h1 className="mt-3 text-2xl font-semibold sm:text-3xl tracking-[-0.04em]">{shopName || "Merchant portal"}</h1>
          </div>
          <div className="flex items-center gap-2"><SignOutButton role="merchant" /></div>
        </header>

        <div className="mt-5 min-w-0 space-y-4 sm:mt-7 sm:space-y-5">
          <section className="rounded-2xl bg-[var(--paper)] p-3 sm:p-4" aria-label="Scan customer QR">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={() => { setNotice(""); setCameraOn((current) => !current) }} aria-expanded={cameraOn} aria-controls="merchant-camera" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--almond)] px-3 py-2 text-sm font-semibold hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]">
                {cameraOn ? <X aria-hidden="true" size={18} /> : <Camera aria-hidden="true" size={18} />}
                {cameraOn ? "Close camera" : "Scan customer QR"}
              </button>
              <span className="text-xs text-[var(--ink-soft)]">or</span>
              <button type="button" onClick={() => { setNotice(""); setPasteOpen((open) => !open) }} aria-expanded={pasteOpen} aria-controls="merchant-paste-link" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--almond)] px-3 py-2 text-sm font-semibold hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]">
                <ClipboardText aria-hidden="true" size={18} /> Paste QR link
              </button>
            </div>
            {cameraOn && (
              <div id="merchant-camera" className="mt-4 max-w-sm">
                <video ref={videoRef} aria-label="QR scanner camera" className="aspect-video w-full rounded-xl bg-black object-cover" playsInline />
                <p className="mt-2 text-xs text-[var(--ink-soft)]">Point your camera at the customer QR.</p>
              </div>
            )}
            {pasteOpen && <div id="merchant-paste-link" className="mx-auto mt-3 max-w-xl">
              <div className="mt-3 flex flex-wrap gap-2">
                <input aria-label="Customer QR link" value={source} onChange={(event) => setSource(event.target.value)} placeholder="Paste customer QR link" className="h-11 min-w-0 basis-32 flex-1 rounded-xl bg-white px-3 text-sm outline-none ring-1 ring-black/10 focus:ring-2 focus:ring-[var(--ink)]" />
                <button type="button" onClick={() => addOrder(source)} className="h-11 rounded-xl bg-[var(--almond)] px-4 text-sm font-semibold">Open</button>
              </div>
            </div>}
            <p aria-live="polite" className={notice ? "mt-3 text-sm text-[var(--ink-soft)]" : "sr-only"}>{notice}</p>
          </section>

          <BillPayments role="merchant" cartGenerations={Object.fromEntries(orders.map((order) => [order.id, order.generation]))} />
          <MerchantBookkeeping />

          {(pendingOrders.length > 0 || orders.length === 0) && (
          <section className="min-w-0" aria-labelledby="customers-title">
            <div className="flex items-end justify-between gap-3">
              <div><h2 id="customers-title" className="text-xl font-semibold tracking-[-0.03em]">Customer carts</h2><p className="mt-1 text-sm text-[var(--ink-soft)]">{pendingOrders.length} {pendingOrders.length === 1 ? "customer" : "customers"}</p></div>
              <ClipboardText size={23} className="text-[var(--ink-soft)]" />
            </div>
            {pendingOrders.length === 0 ? (
              <div className="mt-5 rounded-2xl bg-white px-5 py-12 text-center">
                <UserCircle className="mx-auto text-[var(--ink-soft)]" size={40} />
                <p className="mt-3 font-medium">No customers yet</p>
                <p className="mt-1 text-sm text-[var(--ink-soft)]">Scan a customer’s QR to add their bill here.</p>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {pendingOrders.map((order) => {
                  const expanded = activeOrder === order.id
                  return <article key={order.id} className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/5">
                    <button type="button" onClick={() => setActiveOrder(expanded ? null : order.id)} aria-expanded={expanded} className="flex w-full flex-wrap items-center justify-between gap-3 p-3 text-left sm:p-4">
                      <div className="min-w-0 flex-1 basis-24"><h3 className="truncate font-semibold">{order.customerName || "Customer"}</h3><p className="mt-1 text-sm text-[var(--ink-soft)]">{order.customerPhone || "No phone number on account"}</p></div>
                      <CaretDown aria-hidden="true" className={`shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} size={18} />
                    </button>
                    {expanded && <div className="border-t border-black/5 p-3 sm:p-4">
                      <p className="mb-3 text-xs text-[var(--ink-soft)]">{order.allowMerchantEdits ? "Customer allowed item edits" : "Read-only · Customer controls edits"}</p>
                      <BillItems items={order.items} onQuantityChange={order.allowMerchantEdits ? (itemId, change) => updateQuantity(order.id, itemId, change) : undefined} />
                      <div className="mt-4 flex items-center justify-between border-t border-black/5 pt-3 text-sm"><span className="text-[var(--ink-soft)]">Payment method</span><strong>{paymentNames[order.payment] ?? order.payment}</strong></div>
                      {order.allowMerchantEdits && <p className="mt-3 text-xs leading-relaxed text-[var(--ink-soft)]">Item changes are saved to the customer’s live cart.</p>}
                      <div className="mt-3 flex items-center justify-between border-t border-black/5 pt-3"><span className="font-semibold">Grand total</span><strong className="text-lg tabular-nums">{formatMoney(order.total)}</strong></div>
                      <FinalizeBillButton token={order.token} revision={order.revision} empty={!order.items.length} />
                      <button type="button" onClick={() => removeOrder(order.id)} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--baby-pink)] hover:text-[var(--ink)]"><Trash size={15} /> Cancel customer cart</button>
                    </div>}
                  </article>
                })}
              </div>
            )}
          </section>
          )}
        </div>
      </div>
    </main>
  )
}
