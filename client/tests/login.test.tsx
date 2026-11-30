import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import LoginPage from "../app/login/page"

const { replace, refresh, fetchMock } = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), fetchMock: vi.fn() }))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh }),
}))

describe("role-aware login and signup", () => {
  beforeEach(() => {
    replace.mockClear()
    refresh.mockClear()
    fetchMock.mockReset().mockImplementation(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => String(input).includes("/csrf") ? { csrf_token: "test-csrf" } : {},
    }))
    vi.stubGlobal("fetch", fetchMock)
    window.history.replaceState(null, "", "/login")
  })

  it("defaults to customer and prefills demo credentials", async () => {
    render(<LoginPage />)
    expect(screen.getByRole("button", { name: "Customer" })).toHaveAttribute("aria-pressed", "true")
    expect(await screen.findByLabelText("Email")).toHaveValue("customer@easybill.demo")
    expect(screen.getByLabelText("Password")).toHaveValue("EasyBill123!")
    expect(screen.getByText(/Demo credentials: customer@easybill\.demo/)).toBeInTheDocument()
  })

  it("selects merchant from the query and prefills merchant credentials", async () => {
    window.history.replaceState(null, "", "/login?role=merchant")
    render(<LoginPage />)

    expect(await screen.findByRole("button", { name: "Merchant" })).toHaveAttribute("aria-pressed", "true")
    expect(await screen.findByLabelText("Email")).toHaveValue("merchant@easybill.demo")
    expect(screen.getByLabelText("Password")).toHaveValue("EasyBill123!")
  })

  it("switches role and updates the demo credentials", async () => {
    const user = userEvent.setup()
    render(<LoginPage />)

    await user.click(screen.getByRole("button", { name: "Merchant" }))
    expect(screen.getByLabelText("Email")).toHaveValue("merchant@easybill.demo")
    await user.click(screen.getByRole("button", { name: "Customer" }))
    expect(screen.getByLabelText("Email")).toHaveValue("customer@easybill.demo")
  })

  it("infers merchant role from a protected-route next parameter", async () => {
    window.history.replaceState(null, "", "/login?next=%2Fmerchant")
    render(<LoginPage />)

    expect(await screen.findByRole("button", { name: "Merchant" })).toHaveAttribute("aria-pressed", "true")
    expect(await screen.findByLabelText("Email")).toHaveValue("merchant@easybill.demo")
  })

  it("shows role-specific signup fields and status", async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, "", "/login?role=merchant&mode=signup")
    render(<LoginPage />)

    expect(await screen.findByRole("heading", { name: "Create your account" })).toBeInTheDocument()
    expect(screen.getByLabelText("Email")).toHaveValue("")
    expect(screen.getByLabelText("Password")).toHaveValue("")
    await user.type(screen.getByLabelText("Your name"), "Asha")
    await user.type(screen.getByLabelText("Phone number"), "9876543210")
    await user.type(screen.getByLabelText("Shop name"), "Asha Stores")
    await user.type(screen.getByLabelText("UPI ID (optional)"), "asha.store@bank")
    await user.type(screen.getByLabelText("Email"), "asha@example.com")
    await user.type(screen.getByLabelText("Password"), "LongEnough123!")
    await user.click(screen.getByRole("button", { name: "Create merchant account" }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/merchant"))
    const signupRequest = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/auth/signup"))
    expect(JSON.parse(signupRequest![1].body)).toMatchObject({ email: "asha@example.com", name: "Asha", phone: "9876543210", shop_name: "Asha Stores", upi_id: "asha.store@bank" })
  })

  it("switches between login and signup while clearing entered credentials", async () => {
    const user = userEvent.setup()
    render(<LoginPage />)

    await user.click(screen.getByRole("button", { name: "Create account" }))
    expect(await screen.findByRole("heading", { name: "Create your account" })).toBeInTheDocument()
    expect(screen.getByLabelText("Email")).toHaveValue("")
    expect(screen.getByLabelText("Password")).toHaveValue("")

    await user.click(screen.getByRole("button", { name: "Sign in" }))
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument()
    expect(screen.getByLabelText("Email")).toHaveValue("customer@easybill.demo")
    expect(screen.getByLabelText("Password")).toHaveValue("EasyBill123!")
  })

  it("submits merchant credentials to merchant auth and routes on success", async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, "", "/login?role=merchant")
    render(<LoginPage />)

    await screen.findByLabelText("Email")
    await user.clear(screen.getByLabelText("Email"))
    await user.clear(screen.getByLabelText("Password"))
    await user.type(screen.getByLabelText("Email"), "merchant@easybill.demo")
    await user.type(screen.getByLabelText("Password"), "EasyBill123!")
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/merchant"))
    expect(refresh).toHaveBeenCalled()
    const request = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/auth/signin"))
    expect(JSON.parse(request![1].body)).toEqual({ email: "merchant@easybill.demo", password: "EasyBill123!" })
    expect(request![1].headers).toMatchObject({ "X-CSRF-Token": "test-csrf" })
  })

  it("submits customer credentials to customer auth and routes to checkout", async () => {
    const user = userEvent.setup()
    render(<LoginPage />)

    await user.clear(screen.getByLabelText("Email"))
    await user.clear(screen.getByLabelText("Password"))
    await user.type(screen.getByLabelText("Email"), "customer@easybill.demo")
    await user.type(screen.getByLabelText("Password"), "EasyBill123!")
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/checkout"))
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/auth/customer/signin"))).toBe(true)
  })

  it("shows customer-specific signup status", async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, "", "/login?role=customer&mode=signup")
    render(<LoginPage />)

    expect(await screen.findByRole("heading", { name: "Create your account" })).toBeInTheDocument()
    await user.type(screen.getByLabelText("Full name"), "Ravi")
    await user.type(screen.getByLabelText("Phone number"), "9876543210")
    await user.type(screen.getByLabelText("Email"), "ravi@example.com")
    await user.type(screen.getByLabelText("Password"), "LongEnough123!")
    await user.click(screen.getByRole("button", { name: "Create customer account" }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/checkout"))
    const signupRequest = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/auth/customer/signup"))
    expect(JSON.parse(signupRequest![1].body)).toMatchObject({ email: "ravi@example.com", name: "Ravi", phone: "9876543210" })
    expect(screen.queryByLabelText("Shop name")).not.toBeInTheDocument()
  })

  it("requires a valid length customer phone before signup submission", async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, "", "/login?role=customer&mode=signup")
    render(<LoginPage />)

    await user.type(await screen.findByLabelText("Full name"), "Ravi")
    await user.type(screen.getByLabelText("Phone number"), "123456")
    await user.type(screen.getByLabelText("Email"), "ravi@example.com")
    await user.type(screen.getByLabelText("Password"), "LongEnough123!")
    await user.click(screen.getByRole("button", { name: "Create customer account" }))

    expect(screen.getByLabelText("Phone number")).toHaveAttribute("minLength", "7")
    expect(screen.getByLabelText("Phone number")).toHaveAttribute("maxLength", "30")
    expect(screen.getByLabelText("Phone number")).toBeRequired()
  })

  it("shows backend authentication errors accessibly", async () => {
    const user = userEvent.setup()
    render(<LoginPage />)

    await user.clear(screen.getByLabelText("Email"))
    await user.type(screen.getByLabelText("Email"), "wrong@example.com")
    await user.type(screen.getByLabelText("Password"), "WrongPassword123!")
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => ({
      ok: !String(input).includes("/signin"),
      json: async () => String(input).includes("/csrf") ? { csrf_token: "test-csrf" } : { detail: "Invalid credentials" },
    }))
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    expect(await screen.findByRole("status")).toHaveTextContent("Invalid credentials")
    expect(replace).not.toHaveBeenCalled()
  })

  it("surfaces FastAPI validation detail messages", async () => {
    const user = userEvent.setup()
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => ({
      ok: !String(input).includes("/signin"),
      json: async () => String(input).includes("/csrf")
        ? { csrf_token: "test-csrf" }
        : { detail: [{ type: "value_error", loc: ["body", "email"], msg: "value is not a valid email address" }] },
    }))

    render(<LoginPage />)
    await user.click(screen.getByRole("button", { name: "Sign in" }))

    expect(await screen.findByRole("status")).toHaveTextContent("value is not a valid email address")
    expect(replace).not.toHaveBeenCalled()
  })
})
