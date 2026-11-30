import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { BillPayments, FinalizeBillButton, MerchantUpiSettings } from "../components/bill-payments"

const { billingApiMock } = vi.hoisted(() => ({ billingApiMock: vi.fn() }))
vi.mock("@/lib/billing-api", () => ({
  billingApi: billingApiMock,
  billMoney: (paise: number) => `₹${(paise / 100).toFixed(2)}`,
}))

const sampleBill = {
  id: "bill-test-42",
  cartId: "cart-id",
  cartGeneration: 1,
  customerName: "Asha Rao",
  customerPhone: "9876543210",
  shopName: "Corner Shop",
  merchantName: "Corner Shop owner",
  shopPhone: "9876501234",
  upiId: "corner@bank",
  items: [{ id: 8, name: "Fresh Rice", detail: "1 kg", price: 5000, quantity: 2, image: "https://images.unsplash.com/photo-1586201375761-83865001e31c" }],
  subtotal: 10000,
  discount: 2000,
  total: 8000,
  paymentMethod: "upi" as "cash" | "upi",
  status: "unpaid" as "unpaid" | "merchant_confirmed",
  confirmedAt: null as string | null,
  confirmedBy: null as number | null,
  createdAt: "2026-11-30T12:00:00Z",
}

let serverBills: typeof sampleBill[]
let settings: { upi_id: string; shopName: string }

describe("final bills and payment confirmation UI", () => {
  beforeEach(() => {
    serverBills = [structuredClone(sampleBill)]
    settings = { upi_id: "corner@bank", shopName: "Corner Shop" }
    billingApiMock.mockReset().mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === "merchant/settings" && options?.method === "PUT") {
        settings = { ...settings, ...JSON.parse(String(options.body)) }
        return structuredClone(settings)
      }
      if (path === "merchant/settings") return structuredClone(settings)
      if (path === "bills/finalize") return { ...structuredClone(sampleBill), id: "finalized-77" }
      if (path === "bills") return structuredClone(serverBills)
      if (path.endsWith("/payment-method") && options?.method === "PATCH") {
        const billId = path.split("/")[1]
        const body = JSON.parse(String(options.body))
        serverBills = serverBills.map((bill) => bill.id === billId ? { ...bill, paymentMethod: body.method } : bill)
        return structuredClone(serverBills[0])
      }
      if (path.endsWith("/confirm-payment") && options?.method === "POST") {
        const billId = path.split("/")[1]
        serverBills = serverBills.map((bill) => bill.id === billId ? {
          ...bill,
          status: "merchant_confirmed",
          confirmedAt: "2026-11-30T12:10:00Z",
          confirmedBy: 14,
        } : bill)
        return structuredClone(serverBills[0])
      }
      throw new Error(`Unexpected billing API call: ${path}`)
    })
  })

  it("loads and saves merchant UPI settings", async () => {
    const user = userEvent.setup()
    render(<MerchantUpiSettings />)
    await user.click(await screen.findByText("Your payment details"))
    expect(await screen.findByLabelText("Merchant UPI ID")).toHaveValue("corner@bank")
    await user.clear(screen.getByLabelText("Merchant UPI ID"))
    await user.type(screen.getByLabelText("Merchant UPI ID"), "newshop@bank")
    await user.click(screen.getByRole("button", { name: "Save UPI ID" }))

    await waitFor(() => expect(billingApiMock).toHaveBeenCalledWith("merchant/settings", {
      method: "PUT",
      body: JSON.stringify({ upi_id: "newshop@bank" }),
    }))
    expect(await screen.findByRole("status")).toHaveTextContent("UPI ID saved")
  })

  it("finalizes a merchant cart with its revision and prevents an empty finalization", async () => {
    const user = userEvent.setup()
    const { rerender } = render(<FinalizeBillButton token="stable-cart-token" revision={8} empty={false} />)
    await user.click(screen.getByRole("button", { name: "Proceed to Payment" }))

    expect(await screen.findByRole("status")).toHaveTextContent("Bill #finalized-77 finalized")
    expect(billingApiMock).toHaveBeenCalledWith("bills/finalize", {
      method: "POST",
      body: JSON.stringify({ token: "stable-cart-token", revision: 8 }),
    })
    rerender(<FinalizeBillButton token="stable-cart-token" revision={8} empty />)
    expect(screen.getByRole("button", { name: "Proceed to Payment" })).toBeDisabled()
  })

  it("renders the finalized bill breakdown and customer UPI controls without redundant instructions", async () => {
    const user = userEvent.setup()
    render(<BillPayments role="customer" />)

    expect(await screen.findByRole("heading", { name: "Ready for payment" })).toBeInTheDocument()
    expect(screen.getByRole("article")).toHaveTextContent("Corner Shop · Corner Shop owner · 9876501234")
    const billHeader = screen.getByRole("heading", { name: "Ready for payment" }).parentElement
    expect(billHeader?.textContent).not.toMatch(/₹/)
    const detailsSummary = screen.getByText("Finalized bill details")
    expect(detailsSummary.closest("details")).toHaveAttribute("open")
    expect(screen.getByRole("img", { name: "Fresh Rice" })).toBeInTheDocument()
    expect(screen.getByText("Qty")).toBeInTheDocument()
    expect(screen.getByText("Each")).toBeInTheDocument()
    expect(screen.getByText("Total")).toBeInTheDocument()
    const billDetails = detailsSummary.closest("details")
    expect(billDetails?.textContent).toContain("Fresh Rice")
    expect(billDetails?.textContent).toContain("2")
    expect(billDetails?.textContent).toContain("₹50.00")
    expect(billDetails?.textContent).toContain("₹100.00")
    const financialSummary = screen.getByLabelText("Bill summary")
    expect(screen.getByRole("img", { name: "Fresh Rice" }).compareDocumentPosition(financialSummary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(financialSummary.textContent).toContain("Subtotal₹100.00")
    expect(financialSummary.textContent).toContain("Discount−₹20.00")
    expect(financialSummary.textContent).not.toContain("Additional charges")
    expect(financialSummary.textContent).toContain("Grand total₹80.00")
    expect(billDetails?.textContent).toContain("Asha Rao · 9876543210")
    const payLink = screen.getByRole("link", { name: /open upi app/i })
    expect(payLink).toHaveAttribute("href", expect.stringContaining("upi://pay?"))
    expect(decodeURIComponent(payLink.getAttribute("href")!)).toContain("am=80.00")
    const upiId = screen.getByText("corner@bank")
    expect(upiId.parentElement).toHaveClass("justify-center")
    const copyButton = screen.getByRole("button", { name: "Copy UPI ID" })
    expect(copyButton.textContent).toBe("")
    expect(copyButton.querySelector("svg[aria-hidden='true']")).not.toBeNull()
    expect(screen.queryByText(/Opening the UPI app does not confirm payment/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/The bill will update after the payment provider confirms it/i)).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /confirm payment received|cash received|upi payment received/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Cash" }))
    await waitFor(() => expect(serverBills[0].paymentMethod).toBe("cash"))
    expect(await screen.findByText(/Pay ₹80\.00 in cash at the counter/)).toBeInTheDocument()
    expect(billingApiMock).toHaveBeenCalledWith(`bills/${sampleBill.id}/payment-method`, {
      method: "PATCH",
      body: JSON.stringify({ method: "cash" }),
    })
  })

  it("disables UPI for a bill whose finalized snapshot has no merchant UPI ID", async () => {
    serverBills = [{ ...structuredClone(sampleBill), upiId: "", paymentMethod: "cash" }]
    render(<BillPayments role="customer" />)

    expect(await screen.findByRole("button", { name: "UPI" })).toBeDisabled()
    expect(screen.getByText("UPI is unavailable for this bill because the shop has not provided a UPI ID.")).toBeInTheDocument()
    expect(screen.getByText(/Pay ₹80\.00 in cash at the counter/)).toBeInTheDocument()
  })

  it("requires merchant confirmation, then renders a paid receipt", async () => {
    const user = userEvent.setup()
    serverBills = [{ ...structuredClone(sampleBill), paymentMethod: "cash" }]
    render(<BillPayments role="merchant" />)

    await screen.findByRole("heading", { name: "Ready for payment" })
    await user.click(screen.getByRole("button", { name: "Cash received" }))
    expect(screen.getByText(/Have you counted and received the full cash amount/)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    expect(billingApiMock).not.toHaveBeenCalledWith(`bills/${sampleBill.id}/confirm-payment`, expect.anything())

    await user.click(screen.getByRole("button", { name: "Cash received" }))
    await user.click(screen.getByRole("button", { name: "Confirm payment received" }))
    expect(await screen.findByRole("heading", { name: "Payment confirmed" })).toBeInTheDocument()
    expect(screen.getByRole("article")).toHaveTextContent("Bill #bill-test-42")
    expect(screen.queryByText("Finalized bill details")).not.toBeInTheDocument()
    expect(screen.getByText("Cash received")).toBeInTheDocument()
    expect(screen.getByText(/Payment was recorded by the merchant/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Confirm payment received" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Cash received" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "UPI payment received" })).not.toBeInTheDocument()
    expect(billingApiMock).toHaveBeenCalledWith(`bills/${sampleBill.id}/confirm-payment`, {
      method: "POST",
      body: JSON.stringify({ method: "cash" }),
    })
  })

  it("does not offer manual merchant confirmation for UPI bills", async () => {
    serverBills = [{ ...structuredClone(sampleBill), paymentMethod: "upi" }]
    render(<BillPayments role="merchant" />)

    expect(await screen.findByRole("heading", { name: "Payment processing" })).toBeInTheDocument()
    const pending = screen.getByText("Waiting for payment provider confirmation.")
    const billSummary = screen.getByText("Finalized bill details")
    expect(pending.compareDocumentPosition(billSummary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Payment processing" }).parentElement?.textContent).not.toMatch(/₹/)
    expect(billSummary.closest("details")).toHaveAttribute("open")
    expect(screen.getByText("Fresh Rice")).toBeInTheDocument()
    expect(screen.getByText("2", { selector: "span" })).toBeInTheDocument()
    expect(screen.queryByText("Pay to Corner Shop")).not.toBeInTheDocument()
    expect(screen.queryByText("corner@bank")).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /open upi app/i })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Cash received" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "UPI payment received" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Confirm payment received" })).not.toBeInTheDocument()
    expect(billingApiMock).not.toHaveBeenCalledWith(`bills/${sampleBill.id}/confirm-payment`, expect.anything())
  })

  it("shows a success receipt when an UPI bill is paid", async () => {
    serverBills = [{
      ...structuredClone(sampleBill),
      paymentMethod: "upi",
      status: "merchant_confirmed",
      confirmedAt: "2026-11-30T12:10:00Z",
      confirmedBy: 14,
    }]
    render(<BillPayments role="merchant" />)

    expect(await screen.findByRole("heading", { name: "Payment confirmed" })).toBeInTheDocument()
    expect(screen.getByText("UPI received")).toBeInTheDocument()
    expect(screen.getByRole("article")).toHaveTextContent("₹80.00")
    expect(screen.queryByText("Waiting for payment provider confirmation.")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /confirm payment received/i })).not.toBeInTheDocument()
  })

  it("shows additional charges as a separate financial row", async () => {
    serverBills = [{ ...structuredClone(sampleBill), total: 8500 }]
    render(<BillPayments role="customer" />)

    expect(await screen.findByRole("heading", { name: "Ready for payment" })).toBeInTheDocument()
    const summary = screen.getByLabelText("Bill summary")
    expect(summary.textContent).toContain("Subtotal₹100.00")
    expect(summary.textContent).toContain("Discount−₹20.00")
    expect(summary.textContent).toContain("Additional charges₹5.00")
    expect(summary.textContent).toContain("Grand total₹85.00")
  })

  it("does not expose internal IDs in the customer receipt confirmation", async () => {
    const paidBill = {
      ...structuredClone(sampleBill),
      status: "merchant_confirmed" as const,
      confirmedAt: "2026-11-30T12:10:00Z",
      confirmedBy: 14,
    }
    serverBills = [paidBill]
    render(<BillPayments role="customer" />)
    expect(await screen.findByText("UPI received")).toBeInTheDocument()
    expect(screen.getByRole("article")).toHaveTextContent("Corner Shop")
    expect(screen.queryByText(/Confirmed by merchant #14/)).not.toBeInTheDocument()
  })

  it("hides prior-generation receipts from the merchant live-cart transaction", async () => {
    serverBills = [
      { ...structuredClone(sampleBill), id: "old-generation", status: "merchant_confirmed" },
      { ...structuredClone(sampleBill), id: "current-generation", cartGeneration: 2 },
    ]
    render(<BillPayments role="merchant" cartGenerations={{ "cart-id": 2 }} />)

    await waitFor(() => expect(billingApiMock).toHaveBeenCalledWith("bills"))
    expect(screen.getAllByRole("article")).toHaveLength(1)
    expect(screen.getByRole("article")).toHaveTextContent("Bill #current-generation")
    expect(screen.getByRole("article")).toHaveTextContent("Asha Rao")
    expect(screen.getByRole("article")).not.toHaveTextContent("Bill #old-generation")
    expect(screen.getAllByRole("heading", { name: "Payment processing" })).toHaveLength(1)
  })
})
