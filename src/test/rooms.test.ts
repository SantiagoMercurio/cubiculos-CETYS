import { beforeEach, describe, expect, it } from 'vitest'
import {
  checkMatriculaConflicts,
  checkReservationConflicts,
  createAnnouncement,
  createReservation,
  createRoom,
  deleteAnnouncement,
  deleteRoom,
  getAllReservations,
  getAllRooms,
  getAnnouncements,
  getRooms,
  hasActiveReservation,
  toggleRoomActive,
  updateAnnouncement,
  updateReservationStatuses,
  updateRoom,
} from '@/lib/rooms'

describe('Reservation management', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  describe('createReservation', () => {
    it('creates a reservation successfully', () => {
      const start = new Date()
      start.setHours(10, 0, 0, 0)
      const end = new Date()
      end.setHours(11, 0, 0, 0)

      const reservation = createReservation(
        'cubicle-1',
        '2024001234',
        'Juan Pérez',
        1,
        start.toISOString(),
        end.toISOString()
      )

      expect(reservation).toBeDefined()
      expect(reservation.room_id).toBe('cubicle-1')
      expect(reservation.matricula).toBe('2024001234')
      expect(reservation.fullName).toBe('Juan Pérez')
      expect(reservation.status).toBeDefined()
    })

    it('assigns a unique ID to every reservation', async () => {
      const start = new Date()
      start.setHours(10, 0, 0, 0)
      const end = new Date()
      end.setHours(11, 0, 0, 0)

      const firstReservation = createReservation(
        'cubicle-1',
        '2024001234',
        'Juan Pérez',
        1,
        start.toISOString(),
        end.toISOString()
      )

      // Wait for Date.now() to change because IDs are timestamp-based.
      await new Promise(resolve => setTimeout(resolve, 5))

      const secondReservation = createReservation(
        'cubicle-2',
        '2024001235',
        'María García',
        1,
        start.toISOString(),
        end.toISOString()
      )

      expect(firstReservation.id).not.toBe(secondReservation.id)
    })
  })

  describe('getAllReservations', () => {
    it('returns all reservations for a study room', () => {
      const start = new Date()
      start.setHours(10, 0, 0, 0)
      const end = new Date()
      end.setHours(11, 0, 0, 0)

      createReservation('cubicle-1', '2024001234', 'Juan Pérez', 1, start.toISOString(), end.toISOString())
      createReservation('cubicle-1', '2024001235', 'María García', 1, start.toISOString(), end.toISOString())

      const reservations = getAllReservations().filter(r => r.room_id === 'cubicle-1')
      expect(reservations).toHaveLength(2)
      expect(reservations.every(r => r.room_id === 'cubicle-1')).toBe(true)
    })

    it('returns an empty array when no reservations exist', () => {
      expect(getAllReservations()).toEqual([])
    })
  })

  describe('checkReservationConflicts', () => {
    it('detects scheduling conflicts', () => {
      const firstStart = new Date(Date.now() - 30 * 60 * 1000)
      const firstEnd = new Date(Date.now() + 30 * 60 * 1000)
      createReservation('cubicle-1', '2024001234', 'Juan Pérez', 1, firstStart.toISOString(), firstEnd.toISOString())

      const secondStart = new Date(Date.now() - 15 * 60 * 1000)
      const secondEnd = new Date(Date.now() + 45 * 60 * 1000)

      expect(checkReservationConflicts('cubicle-1', secondStart.toISOString(), secondEnd.toISOString()).length).toBeGreaterThan(0)
    })

    it('does not detect conflicts when schedules do not overlap', () => {
      const firstStart = new Date()
      firstStart.setHours(10, 0, 0, 0)
      const firstEnd = new Date()
      firstEnd.setHours(11, 0, 0, 0)
      createReservation('cubicle-1', '2024001234', 'Juan Pérez', 1, firstStart.toISOString(), firstEnd.toISOString())

      const secondStart = new Date()
      secondStart.setHours(12, 0, 0, 0)
      const secondEnd = new Date()
      secondEnd.setHours(13, 0, 0, 0)

      expect(checkReservationConflicts('cubicle-1', secondStart.toISOString(), secondEnd.toISOString())).toEqual([])
    })
  })

  describe('checkMatriculaConflicts', () => {
    it('detects conflicts when an enrollment number already has a reservation at that time', () => {
      // Only currently active reservations count toward enrollment conflicts.
      const start = new Date(Date.now() - 30 * 60 * 1000)
      const end = new Date(Date.now() + 30 * 60 * 1000)
      createReservation('cubicle-1', '2024001234', 'Juan Pérez', 1, start.toISOString(), end.toISOString())

      const conflictingStart = new Date(Date.now() - 15 * 60 * 1000)
      const conflictingEnd = new Date(Date.now() + 45 * 60 * 1000)

      expect(checkMatriculaConflicts('2024001234', conflictingStart.toISOString(), conflictingEnd.toISOString()).length).toBeGreaterThan(0)
    })

    it('does not detect conflicts for a different enrollment number', () => {
      const start = new Date(Date.now() - 30 * 60 * 1000)
      const end = new Date(Date.now() + 30 * 60 * 1000)
      createReservation('cubicle-1', '2024001234', 'Juan Pérez', 1, start.toISOString(), end.toISOString())

      expect(checkMatriculaConflicts('2024001235', start.toISOString(), end.toISOString())).toEqual([])
    })
  })

  describe('hasActiveReservation', () => {
    it('returns true when an enrollment number has an active reservation', () => {
      const start = new Date(Date.now() - 30 * 60 * 1000)
      const end = new Date(Date.now() + 30 * 60 * 1000)
      createReservation('cubicle-1', '2024001234', 'Juan Pérez', 1, start.toISOString(), end.toISOString())

      updateReservationStatuses()
      expect(hasActiveReservation('2024001234')).toBe(true)
    })

    it('returns false when an enrollment number has no active reservations', () => {
      expect(hasActiveReservation('2024001234')).toBe(false)
    })
  })

  describe('updateReservationStatuses', () => {
    it('marks past reservations as completed', () => {
      const start = new Date(Date.now() - 3 * 60 * 60 * 1000)
      const end = new Date(Date.now() - 60 * 60 * 1000)
      createReservation('cubicle-1', '2024001234', 'Juan Pérez', 1, start.toISOString(), end.toISOString())

      updateReservationStatuses()
      expect(getAllReservations().find(r => r.room_id === 'cubicle-1')?.status).toBe('completed')
    })

    it('does not mark future reservations as active', () => {
      const start = new Date(Date.now() + 2 * 60 * 60 * 1000)
      const end = new Date(Date.now() + 3 * 60 * 60 * 1000)
      createReservation('cubicle-1', '2024001234', 'Juan Pérez', 1, start.toISOString(), end.toISOString())

      updateReservationStatuses()
      // Future reservations are not currently active.
      expect(getAllReservations().find(r => r.room_id === 'cubicle-1')?.status).not.toBe('active')
    })
  })
})

describe('Study room management', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('returns only active study rooms', () => {
    const rooms = getRooms()
    expect(rooms.length).toBeGreaterThan(0)
    expect(rooms.every(room => room.active)).toBe(true)
  })

  it('creates a study room', () => {
    const room = createRoom('Test Study Room', 'Test description', 2)
    expect(room.name).toBe('Test Study Room')
    expect(room.capacity).toBe(2)
    expect(room.active).toBe(true)
  })

  it('updates an existing study room', () => {
    const room = createRoom('Test Study Room', '', 2)
    const updated = updateRoom(room.id, { name: 'Updated Study Room', capacity: 4 })

    expect(updated?.name).toBe('Updated Study Room')
    expect(updated?.capacity).toBe(4)
  })

  it('deletes a study room', () => {
    const room = createRoom('Test Study Room', '', 2)
    deleteRoom(room.id)
    expect(getRooms().find(candidate => candidate.id === room.id)).toBeUndefined()
  })

  it('deactivates an active study room', async () => {
    // Wait for a fresh timestamp ID because previous room tests create rooms too.
    await new Promise(resolve => setTimeout(resolve, 5))
    const room = createRoom('Test Study Room', '', 2)
    toggleRoomActive(room.id)

    expect(getRooms().find(candidate => candidate.id === room.id)).toBeUndefined()
    expect(getAllRooms().find(candidate => candidate.id === room.id)?.active).toBe(false)
  })
})

describe('Announcement management', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('creates an announcement', () => {
    const announcement = createAnnouncement('Test message')
    expect(announcement.message).toBe('Test message')
    expect(announcement.active).toBe(true)
  })

  it('returns only active announcements', () => {
    createAnnouncement('Announcement 1')
    createAnnouncement('Announcement 2')

    const announcements = getAnnouncements()
    expect(announcements).toHaveLength(2)
    expect(announcements.every(announcement => announcement.active)).toBe(true)
  })

  it('updates an announcement', () => {
    const announcement = createAnnouncement('Original message')
    const updated = updateAnnouncement(announcement.id, { message: 'Updated message' })
    expect(updated?.message).toBe('Updated message')
  })

  it('deletes an announcement', () => {
    const announcement = createAnnouncement('Test message')
    deleteAnnouncement(announcement.id)
    expect(getAnnouncements().find(candidate => candidate.id === announcement.id)).toBeUndefined()
  })
})
