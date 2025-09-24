import { supabase } from './supabase'
import { RESERVATION_RULES } from './schemas'
import {
  getRooms as getStoredRooms,
  getAllReservations as getAllStoredReservations,
  getUserReservations as getStoredUserReservations,
  createReservation as createStoredReservation,
  cancelReservation as cancelStoredReservation,
  updateReservation as updateStoredReservation,
  checkReservationConflicts as checkStoredConflicts,
  checkMatriculaConflicts as checkStoredMatriculaConflicts,
  getRoomById as getStoredRoomById,
  hasActiveReservation as hasStoredActiveReservation,
  type Reservation as StoredReservation,
  type Room as StoredRoom,
} from './rooms'

export interface Reservation {
  id: string
  user_id: string
  room_id: string
  start: string
  end: string
  status: 'active' | 'cancelled' | 'completed'
  created_at: string
  updated_at: string
  matricula?: string
  fullName?: string
  partySize?: number
  room?: {
    id: string
    name: string
    description?: string
    capacity: number
  }
}

export interface Room {
  id: string
  name: string
  description?: string
  capacity: number
  active: boolean
}

export interface Blackout {
  id: string
  titulo: string
  descripcion?: string
  inicio: string
  fin: string
  activo: boolean
}

function toReservation(reservation: StoredReservation, rooms: StoredRoom[]): Reservation {
  const room = rooms.find(r => r.id === reservation.room_id)
  return {
    id: reservation.id,
    user_id: '',
    room_id: reservation.room_id,
    start: reservation.start,
    end: reservation.end,
    status: reservation.status,
    created_at: reservation.created_at,
    updated_at: reservation.created_at,
    matricula: reservation.matricula,
    fullName: reservation.fullName,
    partySize: reservation.partySize,
    room: {
      id: reservation.room_id,
      name: room?.name || 'Study room',
      capacity: room?.capacity || 1,
    },
  }
}

export function getRooms(): Room[] {
  return getStoredRooms().map(room => ({
    id: room.id,
    name: room.name,
    description: room.description,
    capacity: room.capacity,
    active: room.active,
  }))
}

export function getRoomById(roomId: string): Room | null {
  const room = getStoredRoomById(roomId)
  if (!room) return null

  return {
    id: room.id,
    name: room.name,
    description: room.description,
    capacity: room.capacity,
    active: room.active,
  }
}

export async function getBlackouts(startDate: Date, endDate: Date): Promise<Blackout[]> {
  const { data, error } = await supabase
    .from('blackouts')
    .select('*')
    .eq('activo', true)
    .gte('inicio', startDate.toISOString())
    .lte('fin', endDate.toISOString())

  if (error) {
    throw new Error(error.message)
  }

  return data || []
}

export async function getReservations(
  roomId?: string,
  startDate?: Date,
  endDate?: Date
): Promise<Reservation[]> {
  const allStored = getAllStoredReservations()
  const rooms = getStoredRooms()
  const now = new Date()

  let filteredReservations = allStored.filter(r => {
    if (r.status === 'cancelled') return false
    const isActive = r.status === 'active'
    const isFuture = new Date(r.start) > now
    return isActive || isFuture
  })

  if (roomId) {
    filteredReservations = filteredReservations.filter(r => r.room_id === roomId)
  }

  if (startDate) {
    filteredReservations = filteredReservations.filter(r => new Date(r.start) >= startDate)
  }

  if (endDate) {
    filteredReservations = filteredReservations.filter(r => new Date(r.end) <= endDate)
  }

  return filteredReservations
    .map(r => toReservation(r, rooms))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
}

export async function getUserReservations(): Promise<Reservation[]> {
  const stored = getStoredUserReservations()
  const rooms = getStoredRooms()

  return stored
    .map(r => toReservation(r, rooms))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
}

export async function createReservation(
  roomId: string,
  matricula: string,
  fullName: string,
  partySize: number,
  start: string,
  end: string
): Promise<Reservation> {
  const validation = validateReservationRules(start, end)
  if (!validation.valid) {
    throw new Error(validation.message!)
  }

  const roomConflicts = checkStoredConflicts(roomId, start, end)
  if (roomConflicts.length > 0) {
    throw new Error('A reservation already exists for this study room in that time slot')
  }

  const matriculaConflicts = checkStoredMatriculaConflicts(matricula, start, end)
  if (matriculaConflicts.length > 0) {
    const conflictRoom = getStoredRooms().find(r => r.id === matriculaConflicts[0].room_id)
    throw new Error(
      `You already have an active reservation in the same time slot (${conflictRoom?.name || 'another study room'})`
    )
  }

  const stored = createStoredReservation(
    roomId,
    matricula,
    fullName,
    partySize,
    start,
    end
  )

  return toReservation(stored, getStoredRooms())
}

export async function cancelReservation(reservationId: string): Promise<void> {
  cancelStoredReservation(reservationId)
}

export async function updateReservation(
  reservationId: string,
  updates: Partial<{
    room_id: string
    matricula: string
    fullName: string
    partySize: number
    start: string
    end: string
    status: 'active' | 'cancelled' | 'completed'
  }>
): Promise<Reservation | null> {
  const updated = updateStoredReservation(reservationId, updates)

  if (!updated) return null

  return toReservation(updated, getStoredRooms())
}

export async function checkReservationConflicts(
  roomId: string,
  start: string,
  end: string
): Promise<Reservation[]> {
  const conflicts = checkStoredConflicts(roomId, start, end)
  const rooms = getStoredRooms()
  return conflicts.map(r => toReservation(r, rooms))
}

export function hasActiveReservation(matricula: string): boolean {
  return hasStoredActiveReservation(matricula)
}

export async function checkMatriculaConflicts(
  matricula: string,
  start: string,
  end: string,
  excludeReservationId?: string
): Promise<Reservation[]> {
  const conflicts = checkStoredMatriculaConflicts(matricula, start, end, excludeReservationId)
  const rooms = getStoredRooms()
  return conflicts.map(r => toReservation(r, rooms))
}

export function validateReservationRules(start: string, end: string): { valid: boolean; message?: string } {
  const startDate = new Date(start)
  const endDate = new Date(end)
  const now = new Date()

  // Compare hours only so the current block can still be booked
  const startHour = startDate.getHours()
  const nowHour = now.getHours()

  if (startHour < nowHour) {
    return { valid: false, message: 'Reservations must be for the current or future time' }
  }

  const durationMinutes = (endDate.getTime() - startDate.getTime()) / (1000 * 60)
  if (durationMinutes < RESERVATION_RULES.MIN_DURATION_MINUTES) {
    return { valid: false, message: `Minimum duration is ${RESERVATION_RULES.MIN_DURATION_MINUTES} minutes` }
  }

  if (durationMinutes > RESERVATION_RULES.MAX_DURATION_MINUTES) {
    const maxHours = RESERVATION_RULES.MAX_DURATION_MINUTES / 60
    return {
      valid: false,
      message: `Maximum duration is ${maxHours} hour${maxHours > 1 ? 's' : ''} (${RESERVATION_RULES.MAX_DURATION_MINUTES} minutes)`,
    }
  }

  const daysInAdvance = (startDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
  if (daysInAdvance > RESERVATION_RULES.MAX_ADVANCE_DAYS) {
    return {
      valid: false,
      message: `Reservations can only be made up to ${RESERVATION_RULES.MAX_ADVANCE_DAYS} days in advance`,
    }
  }

  const endHour = endDate.getHours()
  const openHour = parseInt(RESERVATION_RULES.LIBRARY_HOURS.OPEN.split(':')[0])
  const closeHour = parseInt(RESERVATION_RULES.LIBRARY_HOURS.CLOSE.split(':')[0])

  if (startHour < openHour || endHour > closeHour) {
    return {
      valid: false,
      message: `Reservations must be within library hours (${RESERVATION_RULES.LIBRARY_HOURS.OPEN} - ${RESERVATION_RULES.LIBRARY_HOURS.CLOSE})`,
    }
  }

  return { valid: true }
}

export async function checkDailyReservationLimit(date: string): Promise<boolean> {
  const startOfDay = new Date(date)
  startOfDay.setHours(0, 0, 0, 0)
  const endOfDay = new Date(date)
  endOfDay.setHours(23, 59, 59, 999)

  const { data, error } = await supabase
    .from('reservations')
    .select('id')
    .eq('status', 'active')
    .gte('inicio', startOfDay.toISOString())
    .lte('inicio', endOfDay.toISOString())

  if (error) {
    throw new Error(error.message)
  }

  return (data?.length || 0) < RESERVATION_RULES.MAX_RESERVATIONS_PER_DAY
}

export async function checkWeeklyReservationLimit(startOfWeek: string): Promise<boolean> {
  const start = new Date(startOfWeek)
  const end = new Date(start)
  end.setDate(end.getDate() + 7)

  const { data, error } = await supabase
    .from('reservations')
    .select('id')
    .eq('status', 'active')
    .gte('inicio', start.toISOString())
    .lt('inicio', end.toISOString())

  if (error) {
    throw new Error(error.message)
  }

  return (data?.length || 0) < RESERVATION_RULES.MAX_RESERVATIONS_PER_WEEK
}
