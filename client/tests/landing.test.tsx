import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import HomePage from "../app/page"

function expectPath(link: HTMLElement, path: string) {
  const href = link.getAttribute("href")
  expect(href).toBeTruthy()
  const url = new URL(href!, window.location.origin)
  expect(`${url.pathname}${url.search}`).toBe(path)
}

describe("EasyBill landing page", () => {
  it("shows demo credentials and role-specific sign-in actions", () => {
    render(<HomePage />)
    expect(screen.getByText("merchant@easybill.demo")).toBeInTheDocument()
    expect(screen.getByText("customer@easybill.demo")).toBeInTheDocument()
    expect(screen.getAllByText("EasyBill123!")).toHaveLength(2)
    expect(screen.getByRole("link", { name: /sign in as merchant/i })).toHaveAttribute("href", "/login?role=merchant")
    expect(screen.getByRole("link", { name: /sign in as customer/i })).toHaveAttribute("href", "/login?role=customer")
    expect(screen.queryByRole("link", { name: /sign in to continue/i })).not.toBeInTheDocument()
  })

  it("routes registration CTAs with the chosen role", () => {
    render(<HomePage />)
    expectPath(screen.getByRole("link", { name: /register as merchant/i }), "/login?role=merchant&mode=signup")
    expectPath(screen.getByRole("link", { name: /register as customer/i }), "/login?role=customer&mode=signup")
  })
})
