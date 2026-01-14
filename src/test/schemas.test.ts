import { describe, expect, it } from 'vitest'
import {
  CreateReservationSchema,
  CreateUserSchema,
  VerifyMatriculaSchema,
  RESERVATION_RULES,
} from '@/lib/schemas'

describe('Schema validation', () => {
  describe('CreateReservationSchema', () => {
    it('validates a valid reservation', () => {
      const start = new Date()
      start.setHours(10, 0, 0, 0)
      const end = new Date()
      end.setHours(11, 0, 0, 0)

      const result = CreateReservationSchema.safeParse({
        room_id: '123e4567-e89b-12d3-a456-426614174000',
        start: start.toISOString(),
        end: end.toISOString(),
      })

      expect(result.success).toBe(true)
    })

    it('rejects an end date before the start date', () => {
      const start = new Date()
      start.setHours(11, 0, 0, 0)
      const end = new Date()
      end.setHours(10, 0, 0, 0)

      const result = CreateReservationSchema.safeParse({
        room_id: '123e4567-e89b-12d3-a456-426614174000',
        start: start.toISOString(),
        end: end.toISOString(),
      })

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0].path).toContain('end')
      }
    })

    it('rejects a reservation without a room ID', () => {
      const start = new Date()
      start.setHours(10, 0, 0, 0)
      const end = new Date()
      end.setHours(11, 0, 0, 0)

      const result = CreateReservationSchema.safeParse({
        start: start.toISOString(),
        end: end.toISOString(),
      })

      expect(result.success).toBe(false)
    })
  })

  describe('CreateUserSchema', () => {
    it('validates a valid user', () => {
      const result = CreateUserSchema.safeParse({
        email: 'test@example.com',
        matricula: '2024001234',
      })

      expect(result.success).toBe(true)
    })

    it('rejects an invalid email', () => {
      const result = CreateUserSchema.safeParse({
        email: 'invalid-email',
        matricula: '2024001234',
      })

      expect(result.success).toBe(false)
    })

    it('rejects an empty enrollment number', () => {
      const result = CreateUserSchema.safeParse({
        email: 'test@example.com',
        matricula: '',
      })

      expect(result.success).toBe(false)
    })
  })

  describe('VerifyMatriculaSchema', () => {
    it('validates a valid enrollment number', () => {
      const result = VerifyMatriculaSchema.safeParse({
        matricula: '2024001234',
      })

      expect(result.success).toBe(true)
    })

    it('rejects an empty enrollment number', () => {
      const result = VerifyMatriculaSchema.safeParse({
        matricula: '',
      })

      expect(result.success).toBe(false)
    })

    it('rejects an enrollment number that is too long', () => {
      const result = VerifyMatriculaSchema.safeParse({
        matricula: 'a'.repeat(21),
      })

      expect(result.success).toBe(false)
    })
  })

  describe('RESERVATION_RULES', () => {
    it('defines a maximum duration of 2 hours', () => {
      expect(RESERVATION_RULES.MAX_DURATION_MINUTES).toBe(120)
    })

    it('defines library hours', () => {
      expect(RESERVATION_RULES.LIBRARY_HOURS.OPEN).toBe('08:00')
      expect(RESERVATION_RULES.LIBRARY_HOURS.CLOSE).toBe('22:00')
    })
  })
})

