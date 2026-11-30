import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import CheckoutPage from "../app/checkout/page"

const { cartApiMock, accountFetchMock } = vi.hoisted(() => ({ cartApiMock: vi.fn(), accountFetchMock: vi.fn() }))
vi.mock("@/lib/cart-api", () => ({ cartApi: cartApiMock }))

let savedCart: Record<string, any> | null = null
let customerBills: Record<string, any>[] = []

describe("customer checkout", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/checkout")
    savedCart = null
    customerBills = []
    accountFetchMock.mockReset().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith("/auth/customer/me")) {
        return { ok: true, json: async () => ({ name: "Demo Customer", phone: "9988776655" }) }
      }
      if (url.endsWith("/bills")) return { ok: true, json: async () => structuredClone(customerBills) }
      if (url.endsWith("/bookkeeping/balances")) return { ok: true, json: async () => [] }
      if (url.endsWith("/auth/csrf")) return { ok: true, json: async () => ({ csrf_token: "test-csrf" }) }
      return { ok: false, json: async () => ({ detail: "Unexpected frontend test fetch" }) }
    })
    vi.stubGlobal("fetch", accountFetchMock)
    cartApiMock.mockReset().mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === "mine/new-transaction" && options?.method === "POST") {
        const request = JSON.parse(String(options.body))
        if (!savedCart || request.billId !== savedCart.billId) throw new Error("Bill not found")
        savedCart = { ...savedCart, generation: savedCart.generation + 1, revision: savedCart.revision + 1, lifecycle: "draft", billId: null, items: [], payment: "upi", allowMerchantEdits: false, couponApplied: false, total: 0 }
        return { ...structuredClone(savedCart), customerName: "Demo Customer", customerPhone: "9988776655" }
      }
      if (path === "mine/reopen-transaction" && options?.method === "POST") {
        const request = JSON.parse(String(options.body))
        if (!savedCart || request.billId !== savedCart.billId) throw new Error("Bill not found")
        savedCart = { ...savedCart, generation: savedCart.generation + 1, revision: savedCart.revision + 1, lifecycle: "draft", billId: null, allowMerchantEdits: false }
        customerBills = customerBills.map((bill) => bill.id === request.billId ? { ...bill, status: "cancelled" } : bill)
        return { ...structuredClone(savedCart), customerName: "Demo Customer", customerPhone: "9988776655" }
      }
      if (path === "mine" && options?.method !== "PUT") return savedCart ? { ...structuredClone(savedCart), customerName: "Demo Customer", customerPhone: "9988776655" } : null
      if (path === "mine" && options?.method === "PUT") {
        const body = JSON.parse(String(options.body))
        if (savedCart && body.revision !== savedCart.revision) throw new Error("Cart changed")
        const subtotal = body.items.reduce((sum: number, item: { price: number; quantity: number }) => sum + item.price * item.quantity, 0)
        savedCart = {
          ...body,
          id: "cart-id",
          token: "stable_cart_token_012345678901234567890123",
          generation: savedCart?.generation ?? 1,
          lifecycle: "draft",
          billId: null,
          revision: (savedCart?.revision ?? 0) + 1,
          total: Math.max(0, subtotal - (body.couponApplied ? Math.min(2000, subtotal) : 0)),
        }
        return { ...structuredClone(savedCart), customerName: "Demo Customer", customerPhone: "9988776655" }
      }
      throw new Error(`Unexpected cart API call: ${path}`)
    })
  })

  it("shows the signed-in customer name and phone near the top of checkout", async () => {
    render(<CheckoutPage />)
    const customerInfo = await screen.findByRole("region", { name: "Customer information" })
    const search = await screen.findByRole("textbox", { name: /search the demo catalogue/i })

    expect(customerInfo).toHaveTextContent("Demo Customer")
    expect(customerInfo).toHaveTextContent("9988776655")
    expect(customerInfo.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("keeps the checkout header compact at a 341px viewport", async () => {
    const originalWidth = window.innerWidth
    window.innerWidth = 341
    try {
      render(<CheckoutPage />)
      await screen.findByRole("textbox", { name: /search the demo catalogue/i })

      const title = screen.getByRole("heading", { name: "EasyBill" })
      const header = title.closest("header")
      expect(header).toHaveClass("flex", "items-center", "justify-between", "gap-2")
      expect(header).not.toHaveClass("flex-wrap")

      const signOut = screen.getByRole("button", { name: "Sign out" })
      expect(signOut).toHaveClass("inline-flex")
      expect(signOut.parentElement).toHaveClass("shrink-0")

      const bagBadge = header?.querySelector('div[class*="min-[420px]:flex"]')
      expect(bagBadge).toHaveClass("hidden", "min-[420px]:flex")
      const subtitle = header?.querySelector("p")
      expect(subtitle).toHaveClass("text-[11px]", "min-[400px]:text-xs", "sm:text-sm")
    } finally {
      window.innerWidth = originalWidth
    }
  })

  it("adds a product, changes quantity, and removes it", async () => {
    const user = userEvent.setup()
    render(<CheckoutPage />)
    await screen.findByRole("textbox", { name: /search the demo catalogue/i })

    await user.type(screen.getByRole("textbox", { name: /search the demo catalogue/i }), "bread")
    await user.click(screen.getByRole("button", { name: /add item to cart/i }))
    expect(screen.getByRole("heading", { name: "Whole Wheat Bread" })).toBeInTheDocument()
    expect(screen.getAllByText(/188\.00/)).toHaveLength(2)

    await user.click(screen.getByRole("button", { name: /increase whole wheat bread quantity/i }))
    expect(screen.getAllByText(/236\.00/)).toHaveLength(2)
    await user.click(screen.getByRole("button", { name: /remove whole wheat bread/i }))
    expect(screen.queryByRole("heading", { name: "Whole Wheat Bread" })).not.toBeInTheDocument()
  })

  it("applies EASY20 and rejects an unknown coupon", async () => {
    const user = userEvent.setup()
    render(<CheckoutPage />)
    await screen.findByRole("textbox", { name: /search the demo catalogue/i })

    const coupon = screen.getByLabelText(/apply a coupon/i)
    expect(screen.getAllByText(/140\.00/)).toHaveLength(2)
    await user.type(coupon, "EASY20")
    await user.click(screen.getByRole("button", { name: "Apply" }))
    expect(screen.getByText(/120\.00/)).toBeInTheDocument()

    await user.clear(coupon)
    await user.type(coupon, "NOPE")
    await user.click(screen.getByRole("button", { name: "Apply" }))
    expect(screen.getByText(/Coupon not found\./)).toBeInTheDocument()
    expect(screen.getAllByText(/140\.00/)).toHaveLength(2)
  })

  it("changes payment preference without claiming payment", async () => {
    const user = userEvent.setup()
    render(<CheckoutPage />)
    await screen.findByRole("textbox", { name: /search the demo catalogue/i })

    const cash = screen.getByRole("button", { name: "Cash" })
    await user.click(cash)
    expect(cash).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByText(/does not confirm payment/i)).toBeInTheDocument()
  })

  it("renders a QR for the current list", async () => {
    const user = userEvent.setup()
    render(<CheckoutPage />)
    await screen.findByRole("textbox", { name: /search the demo catalogue/i })

    await user.click(screen.getByRole("button", { name: /show shopping list qr code/i }))
    const qr = screen.getByTitle("QR code for this shopping list").closest("svg")
    expect(qr).toBeInTheDocument()
    expect(qr!.querySelectorAll("path, rect").length).toBeGreaterThan(0)
    expect(screen.getByText("Scan to add this customer bill")).toBeInTheDocument()
  })

  it("copies a stable QR link for the signed-in customer cart", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup()
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
    render(<CheckoutPage />)
    await screen.findByRole("textbox", { name: /search the demo catalogue/i })

    await user.click(screen.getByRole("button", { name: /show shopping list qr code/i }))
    await screen.findByRole("textbox", { name: "Customer QR link" })
    expect(await screen.findByText("Demo Customer")).toBeInTheDocument()
    expect(screen.getByText("9988776655")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Cash" }))
    await user.click(screen.getByRole("checkbox", { name: /allow the merchant to edit this list/i }))
    await user.type(screen.getByRole("textbox", { name: /search the demo catalogue/i }), "bread")
    await user.click(screen.getByRole("button", { name: /add item to cart/i }))

    const linkField = screen.getByLabelText("Customer QR link") as HTMLInputElement
    await waitFor(() => expect(savedCart).toMatchObject({
      payment: "cash",
      allowMerchantEdits: true,
      items: expect.arrayContaining([expect.objectContaining({ id: 3, name: "Whole Wheat Bread", quantity: 1 })]),
    }))
    const shareUrl = new URL(linkField.value)
    const token = new URLSearchParams(shareUrl.hash.slice(1)).get("cart")
    expect(shareUrl.pathname).toBe("/merchant")
    expect(token).toBe("stable_cart_token_012345678901234567890123")
    expect(savedCart).not.toHaveProperty("customerName")
    expect(savedCart).not.toHaveProperty("customerPhone")

    await user.click(screen.getByRole("button", { name: "Copy QR link" }))
    expect(writeText).toHaveBeenCalledWith(linkField.value)
    expect(await screen.findByRole("status")).toHaveTextContent("QR link copied")
  })

  it("shows a manual-copy fallback when clipboard access fails", async () => {
    const user = userEvent.setup()
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error("Clipboard blocked")) },
    })
    render(<CheckoutPage />)
    await screen.findByRole("textbox", { name: /search the demo catalogue/i })

    await user.click(screen.getByRole("button", { name: /show shopping list qr code/i }))
    await user.click(screen.getByRole("button", { name: "Copy QR link" }))

    expect(await screen.findByText("Select and copy the link below, then paste it into the merchant portal.")).toHaveAttribute("role", "status")
    expect((screen.getByLabelText("Customer QR link") as HTMLInputElement).value).toContain("/merchant#cart=")
  })

  it("keeps one share token as cart data changes and restores the saved cart on reload", async () => {
    const user = userEvent.setup()
    const first = render(<CheckoutPage />)
    await screen.findByRole("textbox", { name: /search the demo catalogue/i })
    await waitFor(() => expect(savedCart).not.toBeNull())
    await user.click(screen.getByRole("button", { name: /show shopping list qr code/i }))
    const link = screen.getByLabelText("Customer QR link") as HTMLInputElement
    await waitFor(() => expect(link.value).toContain("/merchant#cart=stable_cart_token_012345678901234567890123"))
    const originalUrl = link.value

    await user.type(screen.getByRole("textbox", { name: /search the demo catalogue/i }), "bread")
    await user.click(screen.getByRole("button", { name: /add item to cart/i }))
    await user.click(screen.getByRole("button", { name: "Cash" }))
    await user.click(screen.getByRole("checkbox", { name: /allow the merchant to edit this list/i }))
    await waitFor(() => expect(savedCart).toMatchObject({ payment: "cash", allowMerchantEdits: true }))
    await waitFor(() => expect(savedCart?.items).toEqual(expect.arrayContaining([expect.objectContaining({ id: 3, quantity: 1 })])))
    expect(link.value).toBe(originalUrl)

    first.unmount()
    render(<CheckoutPage />)
    expect(await screen.findByRole("heading", { name: "Whole Wheat Bread" })).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Cash" })).toHaveAttribute("aria-pressed", "true")
    await user.click(screen.getByRole("button", { name: /show shopping list qr code/i }))
    expect(screen.getByRole("checkbox", { name: /allow the merchant to edit this list/i })).toBeChecked()
  })

  it("locks a paid receipt and starts a new empty editable transaction on request", async () => {
    savedCart = {
      id: "cart-id",
      token: "stable_cart_token_012345678901234567890123",
      generation: 4,
      revision: 17,
      lifecycle: "paid",
      billId: "paid-bill-4",
      items: [{ id: 3, name: "Whole Wheat Bread", detail: "400 grams", price: 4800, quantity: 1 }],
      total: 4800,
      payment: "cash",
      allowMerchantEdits: false,
      couponApplied: false,
    }
    customerBills = [{
      id: "paid-bill-4",
      cartId: "cart-id",
      cartGeneration: 4,
      customerName: "Demo Customer",
      customerPhone: "9988776655",
      shopName: "Corner Shop",
      upiId: "",
      items: structuredClone(savedCart.items),
      total: 4800,
      subtotal: 4800,
      discount: 0,
      paymentMethod: "cash",
      status: "merchant_confirmed",
      confirmedAt: "2026-11-30T12:10:00Z",
      confirmedBy: 1,
      createdAt: "2026-11-30T12:00:00Z",
    }]
    const user = userEvent.setup()
    render(<CheckoutPage />)

    expect(await screen.findByRole("heading", { name: "Payment confirmed" })).toBeInTheDocument()
    expect(screen.getByRole("article")).toHaveTextContent("Bill #paid-bill-4")
    expect(screen.getByRole("article")).toHaveTextContent("Corner Shop")
    expect(screen.queryByRole("textbox", { name: /search the demo catalogue/i })).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Apply a coupon")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Cash" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /confirm payment received/i })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Cancel transaction & return to cart" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "New transaction" }))
    expect(await screen.findByText("Your cart is empty")).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: /search the demo catalogue/i })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Payment confirmed" })).not.toBeInTheDocument()
    expect(savedCart).toMatchObject({ generation: 5, lifecycle: "draft", billId: null, items: [], payment: "upi", allowMerchantEdits: false, couponApplied: false })
    expect(cartApiMock).toHaveBeenCalledWith("mine/new-transaction", { method: "POST", body: JSON.stringify({ billId: "paid-bill-4" }) })
  })

  it("cancels an unpaid transaction and returns to the preserved editable cart", async () => {
    savedCart = {
      id: "cart-id",
      token: "stable_cart_token_012345678901234567890123",
      generation: 4,
      revision: 17,
      lifecycle: "awaiting_payment",
      billId: "pending-bill-4",
      items: [{ id: 3, name: "Whole Wheat Bread", detail: "400 grams", price: 4800, quantity: 2, image: "https://images.unsplash.com/photo-1509440159596-0249088772ff" }],
      total: 9600,
      payment: "cash",
      allowMerchantEdits: false,
      couponApplied: true,
    }
    customerBills = [{
      id: "pending-bill-4",
      cartId: "cart-id",
      cartGeneration: 4,
      customerName: "Demo Customer",
      customerPhone: "9988776655",
      shopName: "Corner Shop",
      upiId: "",
      items: structuredClone(savedCart.items),
      total: 9600,
      subtotal: 9600,
      discount: 0,
      paymentMethod: "cash",
      status: "unpaid",
      confirmedAt: null,
      confirmedBy: null,
      createdAt: "2026-11-30T12:00:00Z",
    }]
    const user = userEvent.setup()
    render(<CheckoutPage />)

    expect(await screen.findByRole("heading", { name: "Ready for payment" })).toBeInTheDocument()
    expect(screen.queryByRole("textbox", { name: /search the demo catalogue/i })).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Cancel transaction & return to cart" }))

    expect(await screen.findByRole("textbox", { name: /search the demo catalogue/i })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Whole Wheat Bread" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /increase whole wheat bread quantity/i })).toBeInTheDocument()
    expect(screen.getByText(/Transaction cancelled\. You can edit your cart\./)).toBeInTheDocument()
    expect(savedCart).toMatchObject({ generation: 5, lifecycle: "draft", billId: null, items: [{ id: 3, quantity: 2 }], payment: "cash", couponApplied: true })
    expect(customerBills[0].status).toBe("cancelled")
    expect(cartApiMock).toHaveBeenCalledWith("mine/reopen-transaction", { method: "POST", body: JSON.stringify({ billId: "pending-bill-4" }) })
  })
})
