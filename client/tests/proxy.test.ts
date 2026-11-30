import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { proxy } from "../proxy"

const fetchMock = vi.fn()

describe("protected page proxy", () => {
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue(new Response("{}", { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)
  })

  it("redirects unsigned users from protected URLs to login", async () => {
    const response = await proxy(new NextRequest("http://easybill.test/checkout?role=customer"))
    expect(response.headers.get("location")).toBe("http://easybill.test/login?role=customer&next=%2Fcheckout%3Frole%3Dcustomer")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("preserves merchant role when an unsigned user opens the merchant portal", async () => {
    const response = await proxy(new NextRequest("http://easybill.test/merchant"))
    expect(response.headers.get("location")).toBe("http://easybill.test/login?role=merchant&next=%2Fmerchant")
  })

  it("requires the merchant session on the merchant route regardless of role query", async () => {
    const request = new NextRequest("http://easybill.test/merchant?role=customer")
    request.cookies.set("easybill_customer_session", "customer-token")
    const response = await proxy(request)

    expect(fetchMock).toHaveBeenCalledWith("http://127.0.0.1:8000/auth/customer/me", expect.any(Object))
    expect(response.headers.get("location")).toBe("http://easybill.test/checkout")
  })

  it("keeps merchant authorization tied to the signed-in merchant session", async () => {
    const request = new NextRequest("http://easybill.test/merchant?role=customer")
    request.cookies.set("easybill_merchant_session", "merchant-token")
    const response = await proxy(request)

    expect(fetchMock).toHaveBeenCalledWith("http://127.0.0.1:8000/auth/me", expect.any(Object))
    expect(response.headers.get("x-middleware-next")).toBe("1")
    expect(response.headers.get("location")).toBeNull()
  })

  it("sends a merchant away from customer checkout even if the URL says customer", async () => {
    const request = new NextRequest("http://easybill.test/checkout?role=customer")
    request.cookies.set("easybill_merchant_session", "merchant-token")
    const response = await proxy(request)
    expect(response.headers.get("location")).toBe("http://easybill.test/merchant")
  })

  it("rejects invalid sessions and clears only the invalid role cookie", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 401 }))
    const request = new NextRequest("http://easybill.test/checkout")
    request.cookies.set("easybill_customer_session", "expired-token")
    const response = await proxy(request)
    expect(response.headers.get("location")).toContain("/login?")
    expect(response.headers.get("set-cookie")).toContain("easybill_customer_session=")
  })
})
