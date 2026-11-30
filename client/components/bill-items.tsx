"use client"

import Image from "next/image"
import { Minus, Plus } from "@phosphor-icons/react"

export type BillLineItem = { id: number; name: string; detail: string; price: number; quantity: number; image?: string }

export function BillItems({ items, onQuantityChange }: { items: BillLineItem[]; onQuantityChange?: (itemId: number, change: -1 | 1) => void }) {
  return <div>
    <div className="mb-2 grid grid-cols-[minmax(0,1fr)_2rem_3rem_3.5rem] gap-1 text-right text-[10px] font-medium text-[var(--ink-soft)] sm:text-xs"><span /><span>Qty</span><span>Each</span><span>Total</span></div>
    <div className="divide-y divide-black/5">
      {items.map((item) => <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_2rem_3rem_3.5rem] items-center gap-1 py-3 first:pt-0 last:pb-0">
        <div className="flex min-w-0 items-center gap-2 text-left">
          {item.image ? <Image src={item.image} alt={item.name} width={56} height={56} className="size-10 shrink-0 rounded-xl object-cover sm:size-14" /> : <div aria-hidden="true" className="size-10 shrink-0 rounded-xl bg-[var(--pistachio)] sm:size-14" />}
          <div className="min-w-0"><p className="break-words text-sm font-medium">{item.name}</p><p className="text-xs text-[var(--ink-soft)]">{item.detail}</p></div>
        </div>
        {onQuantityChange ? <div className="flex flex-col items-center gap-1"><button type="button" aria-label={`Increase ${item.name}`} onClick={() => onQuantityChange(item.id, 1)} className="flex size-6 items-center justify-center rounded-full bg-[var(--pistachio)]"><Plus size={13} /></button><span className="text-xs font-medium tabular-nums">{item.quantity}</span><button type="button" aria-label={`Decrease ${item.name}`} onClick={() => onQuantityChange(item.id, -1)} className="flex size-6 items-center justify-center rounded-full bg-[var(--pistachio)]"><Minus size={13} /></button></div> : <span className="text-right text-xs font-medium tabular-nums">{item.quantity}</span>}
        <span className="text-right text-xs tabular-nums">{formatMoney(item.price)}</span>
        <strong className="text-right text-xs tabular-nums">{formatMoney(item.price * item.quantity)}</strong>
      </div>)}
    </div>
  </div>
}

function formatMoney(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100)
}
