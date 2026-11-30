"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowSquareOut, BookOpen, CheckCircle, Copy, Money, QrCode } from "@phosphor-icons/react"
import { billingApi, billMoney, type Bill } from "@/lib/billing-api"
import { BillItems } from "@/components/bill-items"

const actionClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--almond)] px-4 py-2 text-sm font-semibold hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)] disabled:opacity-50"

export function MerchantUpiSettings() {
  const [upiId, setUpiId] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    billingApi("merchant/settings").then((settings) => setUpiId(settings.upi_id || "")).catch((error) => setNotice(error.message))
  }, [])
  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      const settings = await billingApi("merchant/settings", { method: "PUT", body: JSON.stringify({ upi_id: upiId.trim() }) })
      setUpiId(settings.upi_id || "")
      setNotice("UPI ID saved. It will be used for new finalized bills.")
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save UPI ID") }
    finally { setBusy(false) }
  }
  return <details className="mt-3 border-t border-black/5 pt-3">
    <summary className="cursor-pointer text-sm font-medium">{upiId ? "Your payment details" : "Set up your UPI ID"}</summary>
    <form onSubmit={save} className="mt-3 space-y-2">
      <label className="block text-sm" htmlFor="merchant-upi">Merchant UPI ID</label>
      <div className="flex flex-wrap gap-2">
        <input id="merchant-upi" value={upiId} onChange={(event) => setUpiId(event.target.value)} placeholder="yourshop@bank" autoCapitalize="none" autoCorrect="off" className="h-11 min-w-0 flex-1 basis-40 rounded-xl bg-white px-3 text-base ring-1 ring-black/10" />
        <button className={actionClass} disabled={busy}>{busy ? "Saving..." : "Save UPI ID"}</button>
      </div>
      <p className="text-xs text-[var(--ink-soft)]">Check this ID belongs to your shop before finalizing bills. Existing bills keep their original payment details.</p>
      <p role="status" className="text-sm text-[var(--ink-soft)]">{notice}</p>
    </form>
  </details>
}

export function FinalizeBillButton({ token, revision, empty }: { token: string; revision: number; empty: boolean }) {
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  async function finalize() {
    setBusy(true)
    setNotice("")
    try {
      const bill: Bill = await billingApi("bills/finalize", { method: "POST", body: JSON.stringify({ token, revision }) })
      setNotice(bill.paymentMethod === "pay_later"
        ? `Bill #${bill.id} finalized and added to the customer's shop balance.`
        : `Bill #${bill.id} finalized. The customer can now pay.`)
      window.dispatchEvent(new Event("easybill-bills-updated"))
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not finalize bill") }
    finally { setBusy(false) }
  }
  return <div className="mt-4">
    <button type="button" onClick={finalize} disabled={busy || empty} className={`${actionClass} w-full`}><Money aria-hidden="true" size={19} />{busy ? "Preparing bill..." : "Proceed to Payment"}</button>
    <p role="status" className="mt-2 text-sm">{notice}</p>
  </div>
}

function BillCard({ initialBill, role, refresh }: { initialBill: Bill; role: "merchant" | "customer"; refresh: () => void }) {
  const bill = initialBill
  const paid = bill.status === "merchant_confirmed"
  const isCredit = bill.paymentMethod === "pay_later"
  const remainingBalance = Number.isFinite(bill.remainingBalance) ? bill.remainingBalance : paid ? 0 : bill.total
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [notice, setNotice] = useState("")
  const [repaymentAmount, setRepaymentAmount] = useState((remainingBalance / 100).toFixed(2))
  const [repaymentMethod, setRepaymentMethod] = useState<"cash" | "upi">("cash")
  const repaymentKey = useRef<string | null>(null)
  useEffect(() => setRepaymentAmount((remainingBalance / 100).toFixed(2)), [bill.id, remainingBalance])
  async function changeMethod(method: "cash" | "upi") {
    setBusy(true)
    try {
      await billingApi(`bills/${bill.id}/payment-method`, { method: "PATCH", body: JSON.stringify({ method }) })
      refresh()
      setNotice("")
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not change payment method") }
    finally { setBusy(false) }
  }
  async function confirmReceipt() {
    setBusy(true)
    try {
      await billingApi(`bills/${bill.id}/confirm-payment`, { method: "POST", body: JSON.stringify({ method: bill.paymentMethod }) })
      setConfirming(false)
      refresh()
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not confirm receipt") }
    finally { setBusy(false) }
  }
  async function recordRepayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amountPaise = Math.round(Number(repaymentAmount) * 100)
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0 || amountPaise > remainingBalance) {
      setNotice("Enter a repayment up to the remaining balance.")
      return
    }
    setBusy(true)
    setNotice("")
    try {
      const idempotencyKey = repaymentKey.current ?? crypto.randomUUID()
      repaymentKey.current = idempotencyKey
      await billingApi(`bills/${bill.id}/repayments`, {
        method: "POST",
        body: JSON.stringify({ amount_paise: amountPaise, method: repaymentMethod, idempotency_key: idempotencyKey }),
      })
      repaymentKey.current = null
      window.dispatchEvent(new Event("easybill-bills-updated"))
      refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not record repayment")
    } finally { setBusy(false) }
  }
  const upiLink = `upi://pay?${new URLSearchParams({ pa: bill.upiId || "", pn: bill.shopName, am: (bill.total / 100).toFixed(2), cu: "INR", tr: bill.id, tn: "EasyBill purchase" })}`
  return <article className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/5">
    {paid ? <>
      <h3 className="font-semibold">{isCredit ? "Shop credit settled" : "Payment confirmed"}</h3>
      <p className="mt-1 break-all text-xs text-[var(--ink-soft)]">Bill #{bill.id}</p>
      <div className="mt-4 rounded-xl bg-[var(--pistachio)] p-3" role="status">
        <p className="flex items-center gap-2 font-semibold"><CheckCircle aria-hidden="true" size={22} /> {isCredit ? "Balance fully repaid" : bill.paymentMethod === "cash" ? "Cash received" : "UPI received"}</p>
        <p className="mt-2 text-sm">{billMoney(bill.total)} · confirmed by the merchant</p>
        <p className="mt-1 text-xs text-[var(--ink-soft)]">{bill.confirmedAt ? new Date(bill.confirmedAt).toLocaleString() : ""} · {bill.shopName}</p>
        <p className="mt-2 text-xs text-[var(--ink-soft)]">Payment was recorded by the merchant and has not been independently verified by a bank or payment provider.</p>
      </div>
    </> : <>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="font-semibold">{isCredit ? "Pay-later balance" : role === "merchant" && bill.paymentMethod === "upi" ? "Payment processing" : "Ready for payment"}</h3><p className="mt-1 break-all text-xs text-[var(--ink-soft)]">Bill #{bill.id}</p><p className="mt-1 text-xs text-[var(--ink-soft)]">{role === "customer" ? `${bill.shopName} · ${bill.merchantName}${bill.shopPhone ? ` · ${bill.shopPhone}` : ""}` : `${bill.customerName}${bill.customerPhone ? ` · ${bill.customerPhone}` : ""}`}</p></div>
    </div>
    {role === "merchant" && bill.paymentMethod === "upi" && <p className="mt-2 text-sm text-[var(--ink-soft)]" role="status">Waiting for payment provider confirmation.</p>}
    <details open className="mt-3 text-sm">
      <summary className="cursor-pointer text-[var(--ink-soft)]">Finalized bill details</summary>
      <div className="mt-2"><BillItems items={bill.items} /></div>
      <div className="mt-4 space-y-2 border-t border-black/5 pt-3" aria-label="Bill summary">
        <div className="flex justify-between gap-4 text-sm"><span className="text-[var(--ink-soft)]">Subtotal</span><span className="tabular-nums">{billMoney(bill.subtotal)}</span></div>
        {bill.discount > 0 && <div className="flex justify-between gap-4 text-sm"><span className="text-[var(--ink-soft)]">Discount</span><span className="tabular-nums">−{billMoney(bill.discount)}</span></div>}
        {bill.total - bill.subtotal + bill.discount > 0 && <div className="flex justify-between gap-4 text-sm"><span className="text-[var(--ink-soft)]">Additional charges</span><span className="tabular-nums">{billMoney(bill.total - bill.subtotal + bill.discount)}</span></div>}
        <div className="flex items-center justify-between gap-4 border-t border-black/5 pt-3"><span className="font-semibold">Grand total</span><strong className="text-lg tabular-nums">{billMoney(bill.total)}</strong></div>
      </div>
      <p className="mt-2 break-words text-xs text-[var(--ink-soft)]">{bill.customerName}{bill.customerPhone ? ` · ${bill.customerPhone}` : ""}</p>
    </details>
      {role === "customer" && !isCredit && <fieldset className="mt-4">
        <legend className="mb-2 text-sm font-medium">How would you like to pay?</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["upi", "cash"] as const).map((method) => <button key={method} type="button" onClick={() => changeMethod(method)} disabled={busy || (method === "upi" && !bill.upiId)} aria-pressed={bill.paymentMethod === method} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-medium disabled:opacity-50 ${bill.paymentMethod === method ? "bg-[var(--pistachio)]" : "bg-[var(--baby-pink)]/50"}`}>
            {method === "upi" ? <QrCode size={18} /> : <Money size={18} />}{method === "upi" ? "UPI" : "Cash"}
          </button>)}
        </div>
      </fieldset>}
      {isCredit ? role === "customer" ? <div className="mt-4 rounded-xl bg-[var(--pistachio)]/60 p-3"><p className="flex items-center gap-2 font-semibold"><BookOpen aria-hidden="true" size={18} /> Remaining shop balance</p><strong className="mt-2 block text-xl tabular-nums">{billMoney(remainingBalance)}</strong><p className="mt-2 text-xs text-[var(--ink-soft)]">Shopkeeper: {bill.merchantName}{bill.shopPhone ? ` · ${bill.shopPhone}` : ""}. Contact them to agree on repayment.</p></div> : <form onSubmit={recordRepayment} className="mt-4 space-y-3 rounded-xl bg-[var(--pistachio)]/60 p-3">
        <p className="font-semibold">Record customer repayment</p><p className="text-sm text-[var(--ink-soft)]">Remaining: <strong className="text-[var(--ink)]">{billMoney(remainingBalance)}</strong></p>
        <label className="block text-sm" htmlFor={`repayment-${bill.id}`}>Amount received (₹)</label>
        <input id={`repayment-${bill.id}`} type="number" min="0.01" step="0.01" max={(remainingBalance / 100).toFixed(2)} required value={repaymentAmount} onChange={(event) => { repaymentKey.current = null; setRepaymentAmount(event.target.value) }} className="h-11 w-full rounded-xl bg-white px-3 ring-1 ring-black/10" />
        <label className="block text-sm" htmlFor={`repayment-method-${bill.id}`}>Received by</label>
        <select id={`repayment-method-${bill.id}`} value={repaymentMethod} onChange={(event) => { repaymentKey.current = null; setRepaymentMethod(event.target.value as "cash" | "upi") }} className="h-11 w-full rounded-xl bg-white px-3 ring-1 ring-black/10"><option value="cash">Cash</option><option value="upi">UPI (merchant checked receipt)</option></select>
        <button type="submit" disabled={busy || remainingBalance <= 0} className={`${actionClass} w-full`}>{busy ? "Saving repayment..." : "Record repayment"}</button>
        <p className="text-xs text-[var(--ink-soft)]">This records the merchant’s report of money received; it is not independently verified.</p>
      </form> : bill.paymentMethod === "upi" ? role === "customer" && bill.upiId ? <div className="mt-4 rounded-xl bg-[var(--pistachio)]/60 p-3">
        <p className="text-xs text-center text-[var(--ink-soft)]">Pay to {bill.shopName}</p>
        <div className="mt-2 flex items-center justify-center gap-2"><p className="break-all text-sm font-semibold">{bill.upiId}</p><button type="button" aria-label="Copy UPI ID" className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/70" onClick={async () => {
          try { await navigator.clipboard.writeText(bill.upiId); setNotice("UPI ID copied") } catch { setNotice("Could not copy UPI ID") }
        }}><Copy aria-hidden="true" size={18} /></button></div>
        {bill.upiId === "easybill-demo@easybill.invalid" ? (
          <p className="mt-2 text-center text-xs text-[var(--ink-soft)]">Demo UPI ID for testing only.</p>
        ) : role === "customer" && <>
          <a href={upiLink} className={`${actionClass} mt-3 w-full`}>Open UPI app <ArrowSquareOut aria-hidden="true" size={18} /></a>
        </>}
      </div> : null : <p className="mt-4 text-sm">{role === "customer" ? `Pay ${billMoney(bill.total)} in cash at the counter. The merchant will confirm when received.` : `Cash payment selected. Collect ${billMoney(bill.total)} from the customer.`}</p>}
      {role === "customer" && !bill.upiId && <p className="mt-2 text-xs text-[var(--ink-soft)]">UPI is unavailable for this bill because the shop has not provided a UPI ID.</p>}
      {role === "merchant" && bill.paymentMethod === "cash" && <div className="mt-4">
        {!confirming ? <button type="button" onClick={() => setConfirming(true)} className={`${actionClass} w-full`}>{bill.paymentMethod === "cash" ? "Cash received" : "UPI payment received"}</button> : <div className="rounded-xl bg-[var(--baby-pink)]/50 p-3">
          <p className="text-sm">{bill.paymentMethod === "cash" ? "Have you counted and received the full cash amount?" : "Have you checked that the full amount arrived in your own bank or UPI account?"}</p>
          <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={confirmReceipt} disabled={busy} className={actionClass}>{busy ? "Confirming..." : "Confirm payment received"}</button><button type="button" onClick={() => setConfirming(false)} disabled={busy} className="min-h-11 rounded-xl px-3 text-sm">Cancel</button></div>
        </div>}
      </div>}
    </>}
    <p role="status" className="mt-2 text-sm text-[var(--ink-soft)]">{notice}</p>
  </article>
}

export function BillPayments({ role, activeBillId, cartGenerations }: { role: "merchant" | "customer"; activeBillId?: string | null; cartGenerations?: Record<string, number> }) {
  const [bills, setBills] = useState<Bill[]>([])
  const [error, setError] = useState("")
  const refresh = useCallback(async () => {
    try {
      const latest: Bill[] = await billingApi("bills")
      setBills(latest)
      setError("")
    }
    catch (error) { setError(error instanceof Error ? error.message : "Could not load bills") }
  }, [])
  useEffect(() => {
    void refresh()
    const timer = window.setInterval(refresh, 2000)
    window.addEventListener("easybill-bills-updated", refresh)
    return () => { window.clearInterval(timer); window.removeEventListener("easybill-bills-updated", refresh) }
  }, [refresh])
  const currentGenerationBills = role === "merchant"
    ? bills.filter((bill) => cartGenerations?.[bill.cartId] === undefined || cartGenerations[bill.cartId] === bill.cartGeneration)
    : bills
  const visibleBills = activeBillId !== undefined
    ? currentGenerationBills.filter((bill) => bill.id === activeBillId)
    : role === "merchant"
      ? currentGenerationBills.filter((bill, index) => !currentGenerationBills.slice(0, index).some((earlier) => earlier.cartId === bill.cartId))
      : currentGenerationBills
  if (!visibleBills.length && !error) return null
  return <section aria-label={role === "customer" ? "Your finalized bills" : "Finalized bills and payments"} className="min-w-0">
    {error && <p role="status" className="mb-3 text-sm">{error}</p>}
    <div className="space-y-4">{visibleBills.map((bill) => <BillCard key={bill.id} initialBill={bill} role={role} refresh={refresh} />)}</div>
  </section>
}
