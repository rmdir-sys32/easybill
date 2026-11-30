import "@testing-library/jest-dom/vitest"
import { createElement } from "react"
import type { AnchorHTMLAttributes } from "react"
import { cleanup } from "@testing-library/react"
import { afterEach, vi } from "vitest"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}))

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) =>
    createElement("a", { href, ...props }, children),
}))

afterEach(() => {
  cleanup()
})
