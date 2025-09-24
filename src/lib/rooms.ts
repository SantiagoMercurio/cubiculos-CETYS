export interface Reservation {
  id: string
  room_id: string
  matricula: string
  fullName: string
  partySize: number
  start: string
  end: string
  status: 'active' | 'cancelled' | 'completed'
  created_at: string
}

export interface Room {
  id: string
  name: string
  description?: string
  capacity: number
  active: boolean
}

const DEFAULT_ROOMS: Room[] = [
  { id: 'cubicle-1', name: 'Study Room 1', description: 'Individual study room with desk and chair', capacity: 1, active: true },
  { id: 'cubicle-2', name: 'Study Room 2', description: 'Individual study room with desk and chair', capacity: 1, active: true },
  { id: 'cubicle-3', name: 'Study Room 3', description: 'Individual study room with desk and chair', capacity: 1, active: true },
  { id: 'cubicle-4', name: 'Study Room 4', description: 'Individual study room with desk and chair', capacity: 1, active: true },
  { id: 'cubicle-5', name: 'Study Room 5', description: 'Individual study room with desk and chair', capacity: 1, active: true },
  { id: 'cubicle-6', name: 'Study Room 6', description: 'Individual study room with desk and chair', capacity: 1, active: true },
  { id: 'cubicle-7', name: 'Study Room 7', description: 'Individual study room with desk and chair', capacity: 1, active: true },
  { id: 'cubicle-8', name: 'Study Room 8', description: 'Individual study room with desk and chair', capacity: 1, active: true },
  { id: 'sala-a', name: 'Group Study Room A', description: 'Group room for 4 people with a large table', capacity: 4, active: true },
  { id: 'sala-b', name: 'Group Study Room B', description: 'Group room for 6 people with a large table', capacity: 6, active: true },
]

const ROOMS_KEY = 'library-rooms'
const RESERVATIONS_KEY = 'library-reservations'
const ANNOUNCEMENTS_KEY = 'library-announcements'

function getRoomsFromStorage(): Room[] {
  if (typeof window === 'undefined') return DEFAULT_ROOMS

  try {
    const stored = localStorage.getItem(ROOMS_KEY)
    if (stored) {
      return JSON.parse(stored)
    }
    saveRoomsToStorage(DEFAULT_ROOMS)
    return DEFAULT_ROOMS
  } catch (error) {
    console.error('Error reading rooms from localStorage:', error)
    return DEFAULT_ROOMS
  }
}

function saveRoomsToStorage(rooms: Room[]): void {
  if (typeof window === 'undefined') return

  try {
    localStorage.setItem(ROOMS_KEY, JSON.stringify(rooms))
  } catch (error) {
    console.error('Error saving rooms to localStorage:', error)
  }
}

function getReservationsFromStorage(): Reservation[] {
  if (typeof window === 'undefined') return []

  try {
    const stored = localStorage.getItem(RESERVATIONS_KEY)
    return stored ? JSON.parse(stored) : []
  } catch (error) {
    console.error('Error reading reservations from localStorage:', error)
    return []
  }
}

function saveReservationToStorage(reservation: Reservation): void {
  if (typeof window === 'undefined') return

  try {
    const reservations = getReservationsFromStorage()
    reservations.push(reservation)
    localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(reservations))
  } catch (error) {
    console.error('Error saving reservation to localStorage:', error)
  }
}

function updateReservationInStorage(reservationId: string, updates: Partial<Reservation>): void {
  if (typeof window === 'undefined') return

  try {
    const reservations = getReservationsFromStorage()
    const index = reservations.findIndex(r => r.id === reservationId)
    if (index !== -1) {
      reservations[index] = { ...reservations[index], ...updates }
      localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(reservations))
    }
  } catch (error) {
    console.error('Error updating reservation in localStorage:', error)
  }
}

export function getRooms(): Room[] {
  return getRoomsFromStorage().filter(room => room.active)
}

export function getAllRooms(): Room[] {
  return getRoomsFromStorage()
}

export function getRoomById(roomId: string): Room | null {
  const rooms = getRoomsFromStorage()
  return rooms.find(room => room.id === roomId) || null
}

export function createRoom(
  name: string,
  description: string,
  capacity: number
): Room {
  const room: Room = {
    id: `room-${Date.now()}`,
    name,
    description: description || undefined,
    capacity,
    active: true,
  }

  const rooms = getRoomsFromStorage()
  rooms.push(room)
  saveRoomsToStorage(rooms)

  return room
}

export function updateRoom(
  roomId: string,
  updates: Partial<Pick<Room, 'name' | 'description' | 'capacity' | 'active'>>
): Room | null {
  if (typeof window === 'undefined') return null

  try {
    const rooms = getRoomsFromStorage()
    const index = rooms.findIndex(r => r.id === roomId)

    if (index === -1) {
      return null
    }

    const updatedRoom = { ...rooms[index], ...updates }
    rooms[index] = updatedRoom
    saveRoomsToStorage(rooms)

    return updatedRoom
  } catch (error) {
    console.error('Error updating room:', error)
    return null
  }
}

export function deleteRoom(roomId: string): void {
  if (typeof window === 'undefined') return

  try {
    const rooms = getRoomsFromStorage()
    const filtered = rooms.filter(r => r.id !== roomId)
    saveRoomsToStorage(filtered)
  } catch (error) {
    console.error('Error deleting room:', error)
  }
}

export function toggleRoomActive(roomId: string): Room | null {
  const room = getRoomById(roomId)
  if (!room) return null

  return updateRoom(roomId, { active: !room.active })
}

export function getReservations(): Reservation[] {
  updateReservationStatuses()
  return getReservationsFromStorage().filter(r => r.status === 'active')
}

export function getAllReservations(): Reservation[] {
  updateReservationStatuses()
  return getReservationsFromStorage()
}

export function getUserReservations(): Reservation[] {
  updateReservationStatuses()
  return getReservationsFromStorage().filter(r => r.status === 'active')
}

export function hasActiveReservation(matricula: string): boolean {
  updateReservationStatuses()
  const reservations = getReservationsFromStorage()
  const now = new Date()

  const activeReservations = reservations.filter(reservation => {
    if (reservation.status === 'cancelled') return false
    if (reservation.matricula !== matricula) return false

    const start = new Date(reservation.start)
    const end = new Date(reservation.end)

    const isInProgress = now >= start && now <= end
    const isFuture = now < start

    return isInProgress || isFuture
  })

  return activeReservations.length > 0
}

export function createReservation(
  roomId: string,
  matricula: string,
  fullName: string,
  partySize: number,
  start: string,
  end: string
): Reservation {
  const reservation: Reservation = {
    id: Date.now().toString(),
    room_id: roomId,
    matricula,
    fullName,
    partySize,
    start,
    end,
    status: 'active',
    created_at: new Date().toISOString(),
  }

  saveReservationToStorage(reservation)
  updateReservationStatuses()

  const updatedReservations = getReservationsFromStorage()
  const updatedReservation = updatedReservations.find(r => r.id === reservation.id)
  return updatedReservation || reservation
}

export function cancelReservation(reservationId: string): void {
  updateReservationInStorage(reservationId, { status: 'cancelled' })
}

export function deleteReservation(reservationId: string): void {
  if (typeof window === 'undefined') return

  try {
    const reservations = getReservationsFromStorage()
    const filtered = reservations.filter(r => r.id !== reservationId)
    localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(filtered))
  } catch (error) {
    console.error('Error deleting reservation:', error)
  }
}

export function updateReservation(
  reservationId: string,
  updates: Partial<Omit<Reservation, 'id' | 'created_at'>>
): Reservation | null {
  if (typeof window === 'undefined') return null

  try {
    const reservations = getReservationsFromStorage()
    const index = reservations.findIndex(r => r.id === reservationId)

    if (index === -1) {
      return null
    }

    const updatedReservation = { ...reservations[index], ...updates }
    reservations[index] = updatedReservation
    localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(reservations))

    return updatedReservation
  } catch (error) {
    console.error('Error updating reservation:', error)
    return null
  }
}

export function checkReservationConflicts(
  roomId: string,
  start: string,
  end: string
): Reservation[] {
  updateReservationStatuses()
  const reservations = getReservationsFromStorage()
  const startTime = new Date(start)
  const endTime = new Date(end)
  const now = new Date()

  return reservations.filter(reservation => {
    if (reservation.status === 'cancelled') return false
    if (reservation.room_id !== roomId) return false

    const resStart = new Date(reservation.start)
    const resEnd = new Date(reservation.end)

    const isActive = reservation.status === 'active'
    const isFuture = resStart > now

    if (!isActive && !isFuture) return false

    // Overlap: start < resEnd && end > resStart
    return startTime < resEnd && endTime > resStart
  })
}

export function checkMatriculaConflicts(
  matricula: string,
  start: string,
  end: string,
  excludeReservationId?: string
): Reservation[] {
  updateReservationStatuses()
  const reservations = getReservationsFromStorage()
  const startTime = new Date(start)
  const endTime = new Date(end)

  return reservations.filter(reservation => {
    if (reservation.status !== 'active') return false
    if (excludeReservationId && reservation.id === excludeReservationId) return false
    if (reservation.matricula !== matricula) return false

    const resStart = new Date(reservation.start)
    const resEnd = new Date(reservation.end)

    return startTime < resEnd && endTime > resStart
  })
}

export function getRoomAvailability(roomId: string): boolean {
  updateReservationStatuses()
  const now = new Date()
  const activeReservations = getReservationsFromStorage().filter(r =>
    r.room_id === roomId &&
    r.status === 'active' &&
    new Date(r.start) <= now &&
    new Date(r.end) >= now
  )
  return activeReservations.length === 0
}

// Future bookings are stored as `completed` until their start time so they are
// not treated as currently active; UI maps future+completed → "Pending".
export function updateReservationStatuses(): void {
  if (typeof window === 'undefined') return

  try {
    const reservations = getReservationsFromStorage()
    const now = new Date()
    let hasChanges = false

    const updatedReservations = reservations.map(reservation => {
      // Cancelled only via explicit cancel — never auto-updated
      if (reservation.status === 'cancelled') {
        return reservation
      }

      const start = new Date(reservation.start)
      const end = new Date(reservation.end)

      if (now >= start && now <= end) {
        if (reservation.status !== 'active') {
          hasChanges = true
          return { ...reservation, status: 'active' as const }
        }
      } else if (now > end) {
        if (reservation.status !== 'completed') {
          hasChanges = true
          return { ...reservation, status: 'completed' as const }
        }
      } else if (now < start) {
        if (reservation.status === 'active') {
          hasChanges = true
          return { ...reservation, status: 'completed' as const }
        }
        return reservation
      }

      return reservation
    })

    if (hasChanges) {
      localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(updatedReservations))
    }
  } catch (error) {
    console.error('Error updating reservation statuses:', error)
  }
}

export function cleanExpiredReservations(): void {
  if (typeof window === 'undefined') return

  try {
    const reservations = getReservationsFromStorage()
    const now = new Date()

    const activeReservations = reservations.filter(r => {
      if (r.status === 'cancelled') return false
      const endTime = new Date(r.end)
      return endTime > now
    })

    localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(activeReservations))
  } catch (error) {
    console.error('Error cleaning expired reservations:', error)
  }
}

export interface Announcement {
  id: string
  message: string
  active: boolean
  created_at: string
  updated_at: string
}

function getAnnouncementsFromStorage(): Announcement[] {
  if (typeof window === 'undefined') return []

  try {
    const stored = localStorage.getItem(ANNOUNCEMENTS_KEY)
    return stored ? JSON.parse(stored) : []
  } catch (error) {
    console.error('Error reading announcements from localStorage:', error)
    return []
  }
}

function saveAnnouncementsToStorage(announcements: Announcement[]): void {
  if (typeof window === 'undefined') return

  try {
    localStorage.setItem(ANNOUNCEMENTS_KEY, JSON.stringify(announcements))
  } catch (error) {
    console.error('Error saving announcements to localStorage:', error)
  }
}

export function getAnnouncements(): Announcement[] {
  return getAnnouncementsFromStorage().filter(a => a.active)
}

export function getAllAnnouncements(): Announcement[] {
  return getAnnouncementsFromStorage()
}

export function createAnnouncement(message: string): Announcement {
  const announcement: Announcement = {
    id: Date.now().toString(),
    message,
    active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }

  const announcements = getAnnouncementsFromStorage()
  announcements.push(announcement)
  saveAnnouncementsToStorage(announcements)

  return announcement
}

export function updateAnnouncement(
  announcementId: string,
  updates: Partial<Pick<Announcement, 'message' | 'active'>>
): Announcement | null {
  if (typeof window === 'undefined') return null

  try {
    const announcements = getAnnouncementsFromStorage()
    const index = announcements.findIndex(a => a.id === announcementId)

    if (index === -1) {
      return null
    }

    const updatedAnnouncement = {
      ...announcements[index],
      ...updates,
      updated_at: new Date().toISOString(),
    }
    announcements[index] = updatedAnnouncement
    saveAnnouncementsToStorage(announcements)

    return updatedAnnouncement
  } catch (error) {
    console.error('Error updating announcement:', error)
    return null
  }
}

export function deleteAnnouncement(announcementId: string): void {
  if (typeof window === 'undefined') return

  try {
    const announcements = getAnnouncementsFromStorage()
    const filtered = announcements.filter(a => a.id !== announcementId)
    saveAnnouncementsToStorage(filtered)
  } catch (error) {
    console.error('Error deleting announcement:', error)
  }
}
