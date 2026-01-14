import { beforeEach, describe, expect, it } from 'vitest'
import {
  generateVerificationCode,
  createVerificationCode,
  validateVerificationCode,
  getVerificationCode,
  clearVerificationCode,
} from '@/lib/verification'

describe('Verification system', () => {
  beforeEach(() => {
    clearVerificationCode('2024001234')
  })

  describe('generateVerificationCode', () => {
    it('generates a 6-digit code', () => {
      const code = generateVerificationCode()
      expect(code).toMatch(/^\d{6}$/)
    })

    it('generates different codes for each call', () => {
      const code1 = generateVerificationCode()
      const code2 = generateVerificationCode()
      expect(code1).not.toBe(code2)
    })
  })

  describe('createVerificationCode', () => {
    it('creates a verification code for an enrollment number', () => {
      const { code, email } = createVerificationCode('2024001234')

      expect(code).toMatch(/^\d{6}$/)
      expect(email).toBe('e02024001234@cetys.edu.mx')
    })

    it('generates an email in the correct format', () => {
      const { email } = createVerificationCode('2024001234')
      expect(email).toBe('e02024001234@cetys.edu.mx')
    })

    it('stores the code for later verification', () => {
      const { code } = createVerificationCode('2024001234')
      const stored = getVerificationCode('2024001234')

      expect(stored).toBeDefined()
      expect(stored?.code).toBe(code)
      expect(stored?.matricula).toBe('2024001234')
    })
  })

  describe('validateVerificationCode', () => {
    it('validates a correct code', () => {
      const { code } = createVerificationCode('2024001234')
      const result = validateVerificationCode('2024001234', code)

      expect(result.valid).toBe(true)
      expect(result.message).toBeUndefined()
    })

    it('rejects an incorrect code', () => {
      createVerificationCode('2024001234')
      const result = validateVerificationCode('2024001234', '000000')

      expect(result.valid).toBe(false)
      expect(result.message).toContain('Incorrect')
    })

    it('rejects when no code exists for the enrollment number', () => {
      const result = validateVerificationCode('2024001234', '123456')

      expect(result.valid).toBe(false)
      expect(result.message).toContain('No verification code')
    })

    it('increments failed attempts', () => {
      createVerificationCode('2024001234')

      validateVerificationCode('2024001234', '000000')
      const stored1 = getVerificationCode('2024001234')
      expect(stored1?.attempts).toBe(1)

      validateVerificationCode('2024001234', '000000')
      const stored2 = getVerificationCode('2024001234')
      expect(stored2?.attempts).toBe(2)
    })

    it('rejects after 5 failed attempts', () => {
      createVerificationCode('2024001234')

      for (let i = 0; i < 5; i++) {
        validateVerificationCode('2024001234', '000000')
      }

      const result = validateVerificationCode('2024001234', '000000')
      expect(result.valid).toBe(false)
      expect(result.message).toContain('Too many failed attempts')
      expect(getVerificationCode('2024001234')).toBeNull()
    })

    it('expires after 10 minutes', () => {
      const { code } = createVerificationCode('2024001234')

      const stored = getVerificationCode('2024001234')
      if (stored) {
        stored.expiresAt = Date.now() - 1000
      }

      // cleanupExpiredCodes removes the code before validation.
      const result = validateVerificationCode('2024001234', code)
      expect(result.valid).toBe(false)
      expect(result.message).toContain('No verification code')
    })
  })

  describe('clearVerificationCode', () => {
    it('removes a verification code', () => {
      createVerificationCode('2024001234')
      clearVerificationCode('2024001234')

      const stored = getVerificationCode('2024001234')
      expect(stored).toBeNull()
    })
  })
})
