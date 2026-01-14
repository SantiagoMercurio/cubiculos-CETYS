import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  validateReservationRules,
  checkMatriculaConflicts,
} from '@/lib/reservations'

describe('Reservation validation', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2030-01-01T09:00:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('validateReservationRules', () => {
    it('validates a reservation within library hours', () => {
      const start = new Date()
      start.setDate(start.getDate() + 1)
      start.setHours(10, 0, 0, 0)
      const end = new Date(start)
      end.setHours(11, 0, 0, 0)

      const result = validateReservationRules(
        start.toISOString(),
        end.toISOString()
      )

      expect(result.valid).toBe(true)
    })

    it('rejects a reservation before library hours', () => {
      vi.setSystemTime(new Date('2030-01-01T06:00:00'))
      const start = new Date()
      start.setDate(start.getDate() + 1)
      start.setHours(7, 0, 0, 0)
      const end = new Date(start)
      end.setHours(8, 0, 0, 0)

      const result = validateReservationRules(
        start.toISOString(),
        end.toISOString()
      )

      expect(result.valid).toBe(false)
      expect(result.message).toContain('library hours')
    })

    it('rejects a reservation after library hours', () => {
      const start = new Date()
      start.setDate(start.getDate() + 1)
      start.setHours(22, 0, 0, 0)
      const end = new Date(start)
      end.setHours(23, 0, 0, 0)

      const result = validateReservationRules(
        start.toISOString(),
        end.toISOString()
      )

      expect(result.valid).toBe(false)
      expect(result.message).toContain('library hours')
    })

    it('rejects a reservation exceeding 2 hours', () => {
      const start = new Date()
      start.setDate(start.getDate() + 1)
      start.setHours(10, 0, 0, 0)
      const end = new Date(start)
      end.setHours(13, 0, 0, 0)

      const result = validateReservationRules(
        start.toISOString(),
        end.toISOString()
      )

      expect(result.valid).toBe(false)
      expect(result.message).toContain('2 hour')
    })

    it('allows a reservation lasting exactly 2 hours', () => {
      const start = new Date()
      start.setDate(start.getDate() + 1)
      start.setHours(10, 0, 0, 0)
      const end = new Date(start)
      end.setHours(12, 0, 0, 0)

      const result = validateReservationRules(
        start.toISOString(),
        end.toISOString()
      )

      expect(result.valid).toBe(true)
    })

    it('allows booking the current time block', () => {
      const now = new Date()
      const start = new Date(now)
      start.setMinutes(0, 0, 0)
      const end = new Date(start)
      end.setHours(end.getHours() + 1)

      const result = validateReservationRules(
        start.toISOString(),
        end.toISOString()
      )

      // This rule applies only within library hours (08:00 - 22:00).
      if (start.getHours() >= 8 && end.getHours() <= 22) {
        expect(result.valid).toBe(true)
      } else {
        expect(result.valid).toBe(false)
      }
    })
  })

  describe('checkMatriculaConflicts', () => {
    it('detects scheduling conflicts for the same enrollment number', async () => {
      const { createReservation } = await import('@/lib/rooms')

      const firstStart = new Date(Date.now() - 30 * 60 * 1000)
      const firstEnd = new Date(Date.now() + 30 * 60 * 1000)

      createReservation(
        'cubicle-1',
        '2024001234',
        'Juan Pérez',
        1,
        firstStart.toISOString(),
        firstEnd.toISOString()
      )

      const secondStart = new Date(Date.now() - 15 * 60 * 1000)
      const secondEnd = new Date(Date.now() + 45 * 60 * 1000)

      const conflicts = await checkMatriculaConflicts(
        '2024001234',
        secondStart.toISOString(),
        secondEnd.toISOString()
      )

      expect(conflicts.length).toBeGreaterThan(0)
    })

    it('does not detect conflicts when schedules do not overlap', async () => {
      const { createReservation } = await import('@/lib/rooms')

      const firstStart = new Date(Date.now() - 30 * 60 * 1000)
      const firstEnd = new Date(Date.now() + 30 * 60 * 1000)

      createReservation(
        'cubicle-1',
        '2024001234',
        'Juan Pérez',
        1,
        firstStart.toISOString(),
        firstEnd.toISOString()
      )

      const secondStart = new Date(Date.now() + 2 * 60 * 60 * 1000)
      const secondEnd = new Date(Date.now() + 3 * 60 * 60 * 1000)

      const conflicts = await checkMatriculaConflicts(
        '2024001234',
        secondStart.toISOString(),
        secondEnd.toISOString()
      )

      expect(conflicts.length).toBe(0)
    })
  })
})

