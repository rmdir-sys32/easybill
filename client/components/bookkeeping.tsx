"use client"

import { useCallback, useEffect, useState } from "react"
import { BookOpen, Storefront, UserCircle } from "@phosphor-icons/react"
import { billingApi, billMoney } from "@/lib/billing-api"

type LedgerEntry = {
  id: number
  billId: string
  type: "charge" | "repayment" | "reversal"
  amount: number
  method: "cash" | "upi" | null
  note: string
  createdAt: string | null
}

type CustomerBalance = {
  shopId: number
  shopName: string
  merchantName: string
  merchantPhone: string
  customerName: string
  balance: number
  entries: LedgerEntry[]
}

type MerchantBalance = {
  customerId: number
  customerName: string
  customerPhone: string
  balance: number
}

function useBookkeeping<T>(path: string) {
  const [rows, setRows] = useState<T[]>([])
  const [error, setError] = useState("")
  const refresh = useCallback(async () => {
    try {
      setRows(await billingApi(path))
      setError("")
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load balances")
    }
  }, [path])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(refresh, 5000)
    window.addEventListener("easybill-bills-updated", refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("easybill-bills-updated", refresh)
    }
  }, [refresh])

  return { rows, error }
}

export function CustomerBookkeeping() {
  const { rows, error } = useBookkeeping<CustomerBalance>("bookkeeping/balances")
  return <section aria-labelledby="customer-balances-title" className="mt-5 min-w-0">
    <h2 id="customer-balances-title" className="flex items-center gap-2 text-lg font-semibold">
      <BookOpen aria-hidden="true" size={21} /> Pay-later balances
    </h2>
    <p className="mt-1 text-sm text-[var(--ink-soft)]">Shop credit is tracked separately for each shop.</p>
    {error ? <p role="status" className="mt-3 text-sm text-[var(--ink-soft)]">{error}</p> : rows.length === 0 ? (
      <p className="mt-3 rounded-xl bg-white/75 p-3 text-sm text-[var(--ink-soft)]">No outstanding shop balances.</p>
    ) : <div className="mt-3 space-y-3">{rows.map((row) => <article key={row.shopId} className="rounded-2xl bg-white p-4 ring-1 ring-black/5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-semibold"><Storefront aria-hidden="true" size={18} />{row.shopName}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--ink-soft)]"><UserCircle aria-hidden="true" size={16} />{row.merchantName}</p>
          {row.merchantPhone && <a className="mt-1 inline-block text-sm underline underline-offset-2" href={`tel:${row.merchantPhone}`}>{row.merchantPhone}</a>}
        </div>
        <div className="shrink-0 text-right"><p className="text-xs text-[var(--ink-soft)]">Remaining</p><strong className="text-lg tabular-nums">{billMoney(row.balance)}</strong></div>
      </div>
      <details className="mt-3 border-t border-black/5 pt-2">
        <summary className="cursor-pointer text-sm text-[var(--ink-soft)]">Bookkeeping history</summary>
        <ul className="mt-2 space-y-2">{row.entries.map((entry) => <li key={entry.id} className="flex items-start justify-between gap-3 text-sm">
          <span>{entry.type === "charge" ? "Added to shop credit" : entry.type === "repayment" ? `Repayment${entry.method ? ` · ${entry.method.toUpperCase()}` : ""}` : "Cancelled credit"}<span className="block text-xs text-[var(--ink-soft)]">{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : ""}{entry.note ? ` · ${entry.note}` : ""}</span></span>
          <span className="shrink-0 tabular-nums">{entry.type === "charge" ? "+" : "−"}{billMoney(entry.amount)}</span>
        </li>)}</ul>
      </details>
      <p className="mt-3 text-xs text-[var(--ink-soft)]">Confirm repayment timing and amount with the shopkeeper.</p>
    </article>)}</div>}
  </section>
}

export function MerchantBookkeeping() {
  const { rows, error } = useBookkeeping<MerchantBalance>("bookkeeping/customers")
  const total = rows.reduce((amount, row) => amount + row.balance, 0)
  return <section aria-labelledby="merchant-balances-title" className="mt-5 min-w-0">
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div><h2 id="merchant-balances-title" className="flex items-center gap-2 text-lg font-semibold"><BookOpen aria-hidden="true" size={21} /> Customer balances</h2><p className="mt-1 text-sm text-[var(--ink-soft)]">Outstanding pay-later bills for your shop.</p></div>
      {rows.length > 0 && <strong className="tabular-nums">{billMoney(total)} due</strong>}
    </div>
    {error ? <p role="status" className="mt-3 text-sm text-[var(--ink-soft)]">{error}</p> : rows.length === 0 ? (
      <p className="mt-3 rounded-xl bg-white/75 p-3 text-sm text-[var(--ink-soft)]">No customers currently owe this shop.</p>
    ) : <div className="mt-3 space-y-2">{rows.map((row) => <article key={row.customerId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3 ring-1 ring-black/5">
      <div className="min-w-0"><h3 className="font-medium">{row.customerName}</h3><p className="mt-0.5 text-sm text-[var(--ink-soft)]">{row.customerPhone || "No phone number"}</p></div>
      <strong className="tabular-nums">{billMoney(row.balance)}</strong>
    </article>)}</div>}
    {rows.length > 0 && <p className="mt-3 text-xs text-[var(--ink-soft)]">Record each repayment from its finalized bill above.</p>}
  </section>
}
