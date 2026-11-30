import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import MerchantPage from "../app/merchant/page"

const { cartApiMock, billingApiMock } = vi.hoisted(() => ({ cartApiMock: vi.fn(), billingApiMock: vi.fn() }))
vi.mock("@/lib/cart-api", () => ({ cartApi: cartApiMock }))
vi.mock("@/lib/billing-api", () => ({
  billingApi: billingApiMock,
  billMoney: (paise: number) => `₹${(paise / 100).toFixed(2)}`,
}))

const token = "stable_cart_token_012345678901234567890123"
const secondToken = "another_cart_token_0123456789012345678901"
let serverCart: Record<string, any>
let secondServerCart: Record<string, any>
let serverBills: Record<string, any>[]

function makeCart(overrides: Record<string, any> = {}) {
  return {
    id: "cart-id",
    token,
    revision: 1,
    generation: 1,
    lifecycle: "draft",
    billId: null,
    customerName: "Ravi Kumar",
    customerPhone: "9876543210",
    items: [{ id: 3, name: "Whole Wheat Bread", detail: "400 grams", price: 4800, quantity: 2, image: "https://images.unsplash.com/photo-1509440159596-0249088772ff" }],
    total: 9600,
    payment: "upi",
    allowMerchantEdits: false,
    couponApplied: false,
    ...overrides,
  }
}

function cartUrl(cartToken = token) {
  return `https://easybill.test/merchant#cart=${cartToken}`
}

describe("merchant live carts", () => {
  beforeEach(() => {
    localStorage.clear()
    window.history.replaceState(null, "", "/merchant")
    serverCart = makeCart()
    secondServerCart = makeCart({ id: "second-cart-id", token: secondToken, customerName: "Mina Shah", customerPhone: "9123456789", total: 12000 })
    serverBills = []
    billingApiMock.mockReset().mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === "merchant/settings") return { upi_id: "", shopName: "Test Store" }
      if (path === "bills") return structuredClone(serverBills)
      if (path === "bills/finalize" && options?.method === "POST") {
        const request = JSON.parse(String(options.body))
        const cart = request.token === secondToken ? secondServerCart : serverCart
        const bill = {
          id: "new-bill",
          cartId: cart.id,
          cartGeneration: cart.generation,
          customerName: cart.customerName,
          customerPhone: cart.customerPhone,
          shopName: "Test Store",
          upiId: "",
          items: structuredClone(cart.items),
          total: cart.total,
          subtotal: cart.total,
          discount: 0,
          paymentMethod: "cash",
          status: "unpaid",
          confirmedAt: null,
          confirmedBy: null,
          createdAt: "2026-11-30T00:00:00Z",
        }
        cart.lifecycle = "awaiting_payment"
        cart.billId = bill.id
        cart.revision += 1
        serverBills = [...serverBills, bill]
        return structuredClone(bill)
      }
      throw new Error(`Unexpected billing API call: ${path}`)
    })
    cartApiMock.mockReset().mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === `shared/${token}/quantity` && options?.method === "PATCH") {
        const change = JSON.parse(String(options.body))
        if (!serverCart.allowMerchantEdits) throw new Error("Customer has not allowed edits")
        if (serverCart.revision !== change.revision) throw new Error("Cart changed. Try again with the latest cart.")
        serverCart = {
          ...serverCart,
          revision: serverCart.revision + 1,
          items: serverCart.items.map((item: { id: number; quantity: number }) => item.id === change.itemId ? { ...item, quantity: item.quantity + change.change } : item),
        }
        serverCart.total = serverCart.items.reduce((sum: number, item: { price: number; quantity: number }) => sum + item.price * item.quantity, 0)
        return structuredClone(serverCart)
      }
      if (path === `shared/${token}`) return structuredClone(serverCart)
      if (path === `shared/${secondToken}`) return structuredClone(secondServerCart)
      if (path.startsWith("shared/")) throw new Error("Cart not found")
      throw new Error(`Unexpected cart API call: ${path}`)
    })
  })

  it("opens a stable cart token from the QR hash and displays customer bill details", async () => {
    window.history.replaceState(null, "", `/merchant#cart=${token}`)
    render(<MerchantPage />)

    expect(await screen.findByRole("heading", { name: "Test Store" })).toBeInTheDocument()
    expect(screen.queryByText("Set up your UPI ID")).not.toBeInTheDocument()
    expect(screen.queryByText(/UPI ID saved/)).not.toBeInTheDocument()
    const header = screen.getByRole("heading", { name: "Test Store" }).closest("header")
    expect(header?.querySelectorAll("svg")).toHaveLength(2)
    const scanButton = screen.getByRole("button", { name: "Scan customer QR" })
    const pasteButton = screen.getByRole("button", { name: "Paste QR link" })
    expect(scanButton.parentElement).toBe(pasteButton.parentElement)
    expect(scanButton.parentElement).toHaveClass("justify-center")
    expect(scanButton.parentElement).toHaveTextContent("or")
    await userEvent.click(pasteButton)
    expect(screen.getByRole("textbox", { name: "Customer QR link" })).toBeInTheDocument()
    const bill = await screen.findByRole("button", { name: /ravi kumar/i })
    expect(bill).not.toHaveTextContent(/₹|Grand total/)
    expect(bill.querySelector("svg")).not.toBeNull()
    expect(bill).not.toHaveTextContent("UPI")
    expect(window.location.hash).toBe("")
    if (bill.getAttribute("aria-expanded") === "false") await userEvent.click(bill)
    expect(screen.getByText("Read-only · Customer controls edits")).toBeInTheDocument()
    expect(screen.getByText("Whole Wheat Bread")).toBeInTheDocument()
    const productImage = screen.getByRole("img", { name: "Whole Wheat Bread" })
    expect(productImage).toBeInTheDocument()
    const productRow = productImage.closest("div.py-3")
    expect(screen.getByText("Qty")).toBeInTheDocument()
    expect(screen.getByText("Each")).toBeInTheDocument()
    expect(screen.getByText("Total")).toBeInTheDocument()
    expect(productRow?.textContent).toContain("2")
    expect(productRow?.textContent).toContain("₹48.00")
    expect(productRow?.textContent).toContain("₹96.00")
    expect(screen.getByText("Grand total").parentElement).toHaveTextContent("₹96.00")
    expect(screen.getByText("Payment method").parentElement).toHaveTextContent("UPI")
    const proceedButton = screen.getByRole("button", { name: "Proceed to Payment" })
    expect(proceedButton.querySelector("svg[aria-hidden='true']")).not.toBeNull()
    expect(screen.queryByText(/Check all items before finalizing/)).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Cancel customer cart" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Increase Whole Wheat Bread" })).not.toBeInTheDocument()
  })

  it("omits payment method from the collapsed customer cart row", async () => {
    localStorage.setItem("easybill-merchant-orders", JSON.stringify([token]))
    render(<MerchantPage />)
    const bill = await screen.findByRole("button", { name: /ravi kumar/i })

    expect(bill).toHaveAttribute("aria-expanded", "false")
    expect(bill).not.toHaveTextContent("UPI")
    await userEvent.click(bill)
    expect(screen.getByText("Payment method").parentElement).toHaveTextContent("UPI")
  })

  it("rejects malformed or unavailable QR tokens", async () => {
    window.history.replaceState(null, "", "/merchant#order=old-payload")
    render(<MerchantPage />)
    expect(await screen.findByText("That QR does not contain a valid EasyBill cart link.")).toBeInTheDocument()

    const user = userEvent.setup()
    await user.click(screen.getByRole("button", { name: "Paste QR link" }))
    fireEvent.change(screen.getByRole("textbox", { name: "Customer QR link" }), { target: { value: `https://easybill.test/merchant#cart=${"m".repeat(43)}` } })
    await user.click(screen.getByRole("button", { name: "Open" }))
    expect(await screen.findByText("Cart not found")).toBeInTheDocument()
  })

  it("accepts a pasted QR URL and persists its stable token for portal reloads", async () => {
    const user = userEvent.setup()
    render(<MerchantPage />)
    await user.click(screen.getByRole("button", { name: "Paste QR link" }))
    fireEvent.change(screen.getByRole("textbox", { name: "Customer QR link" }), { target: { value: cartUrl() } })
    await user.click(screen.getByRole("button", { name: "Open" }))

    expect(await screen.findByRole("button", { name: /ravi kumar/i })).toBeInTheDocument()
    expect(localStorage.getItem("easybill-merchant-orders")).toBe(JSON.stringify([token]))
  })

  it("refreshes permission changes and sends authorized quantity edits with the latest revision", async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, "", `/merchant#cart=${token}`)
    render(<MerchantPage />)
    const bill = await screen.findByRole("button", { name: /ravi kumar/i })
    if (bill.getAttribute("aria-expanded") === "false") await user.click(bill)
    expect(screen.queryByRole("button", { name: "Increase Whole Wheat Bread" })).not.toBeInTheDocument()

    serverCart = makeCart({ allowMerchantEdits: true, revision: 2, payment: "cash" })
    const increase = await screen.findByRole("button", { name: "Increase Whole Wheat Bread" }, { timeout: 4000 })
    expect(screen.getByText("Customer allowed item edits")).toBeInTheDocument()
    expect(screen.getAllByText("Cash").length).toBeGreaterThan(0)
    await user.click(increase)

    await waitFor(() => expect(serverCart.items[0].quantity).toBe(3))
    expect(cartApiMock).toHaveBeenCalledWith(`shared/${token}/quantity`, {
      method: "PATCH",
      body: JSON.stringify({ itemId: 3, change: 1, revision: 2 }),
    })
  })

  it("shows each cart only once when a matching bill exists and hides a cart after finalization", async () => {
    serverCart = makeCart({ lifecycle: "awaiting_payment", billId: "active-bill", revision: 2 })
    serverBills = [{
      id: "active-bill",
      cartId: "cart-id",
      cartGeneration: 1,
      customerName: "Ravi Kumar",
      customerPhone: "9876543210",
      shopName: "Test Store",
      upiId: "",
      items: structuredClone(serverCart.items),
      total: 9600,
      subtotal: 9600,
      discount: 0,
      paymentMethod: "cash",
      status: "unpaid",
      confirmedAt: null,
      confirmedBy: null,
      createdAt: "2026-11-30T00:00:00Z",
    }]
    localStorage.setItem("easybill-merchant-orders", JSON.stringify([token, secondToken]))
    const user = userEvent.setup()
    render(<MerchantPage />)

    expect(await screen.findByText("Ready for payment")).toBeInTheDocument()
    expect(await screen.findByText("Bill #active-bill")).toBeInTheDocument()
    expect(screen.getByText("Bill #active-bill").closest("article")).toHaveTextContent("Ravi Kumar")
    expect(screen.getAllByText("Bill #active-bill")).toHaveLength(1)
    expect(await screen.findByRole("button", { name: /mina shah/i })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /ravi kumar/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /mina shah/i }))
    await user.click(screen.getByRole("button", { name: "Proceed to Payment" }))

    expect(await screen.findByText("Bill #new-bill")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("button", { name: /mina shah/i })).not.toBeInTheDocument())
    expect(screen.queryByRole("button", { name: /ravi kumar/i })).not.toBeInTheDocument()
    expect(screen.getAllByText("Bill #active-bill")).toHaveLength(1)
    expect(screen.getAllByText("Ready for payment")).toHaveLength(2)
  })
})
