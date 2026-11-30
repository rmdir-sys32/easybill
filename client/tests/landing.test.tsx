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
  it("keeps development credentials out of non-development builds", () => {
    render(<HomePage />)
    expect(screen.queryByText("merchant@easybill.demo")).not.toBeInTheDocument()
    expect(screen.queryByText("customer@easybill.demo")).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: /sign in to continue/i })).toHaveAttribute("href", "/login")
  })

  it("routes registration CTAs with the chosen role", () => {
    render(<HomePage />)
    expectPath(screen.getByRole("link", { name: /register as merchant/i }), "/login?role=merchant&mode=signup")
    expectPath(screen.getByRole("link", { name: /register as customer/i }), "/login?role=customer&mode=signup")
  })
})
