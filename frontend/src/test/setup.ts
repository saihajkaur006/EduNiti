import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

// A simple in-memory localStorage, the same on every Node version.
const box = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => box.get(k) ?? null,
  setItem: (k: string, v: string) => void box.set(k, v),
  removeItem: (k: string) => void box.delete(k),
  clear: () => box.clear(),
})
window.scrollTo = () => {}

beforeEach(() => box.clear())
afterEach(() => cleanup())

// jsdom has no matchMedia. Report reduced motion, so the app skips its animation delays in tests.
window.matchMedia = ((query: string) => ({
  matches: query.includes('prefers-reduced-motion'), media: query, onchange: null,
  addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia
