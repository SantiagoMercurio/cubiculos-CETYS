// Global test configuration.
import { beforeEach, vi } from 'vitest'

// Dummy credentials let Supabase-dependent modules import safely.
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'http://localhost:54321'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key'

// localStorage mock.
const localStorageMock = (() => {
  let store: Record<string, string> = {}

  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString()
    },
    removeItem: (key: string) => {
      delete store[key]
    },
    clear: () => {
      store = {}
    },
  }
})()

// Provide the mock on window.
Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
})

// Clear localStorage before each test.
beforeEach(() => {
  localStorage.clear()
})

// Silence console noise during tests.
global.console = {
  ...console,
  error: vi.fn(),
  warn: vi.fn(),
}

