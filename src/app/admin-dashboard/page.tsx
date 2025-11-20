'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AdminAuthGuard } from '@/components/admin-auth-guard'
import { getRooms, createReservation, updateReservation, cancelReservation, checkReservationConflicts } from '@/lib/reservations'
import { Room, Reservation } from '@/lib/reservations'
import { 
  getAllAnnouncements,
  getAllReservations as getAllStoredReservations,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  getAllRooms,
  createRoom,
  updateRoom,
  deleteRoom,
  toggleRoomActive,
  deleteReservation,
  type Announcement,
  type Room as ManagedRoom
} from '@/lib/rooms'
import { Calendar, Clock, MapPin, LogOut, Plus, Edit, Trash2, X, FileText, Users, AlertTriangle, MessageSquare } from 'lucide-react'
import { toast } from 'sonner'
import { CETYS_CLASSES } from '@/lib/cetys-colors'
import Image from 'next/image'

const reservationSchema = z.object({
  matricula: z.string().min(1, 'Student ID is required'),
  startTime: z.string().min(1, 'Start time is required'),
  endTime: z.string().min(1, 'End time is required'),
  room_id: z.string().min(1, 'A study room must be selected'),
}).refine((data) => {
  return data.endTime > data.startTime
}, {
  message: 'End time must be after start time',
  path: ['endTime']
}).refine((data) => {
  const start = new Date(`2000-01-01T${data.startTime}`)
  const end = new Date(`2000-01-01T${data.endTime}`)
  const durationHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60)
  return durationHours <= 2
}, {
  message: 'A reservation cannot exceed 2 hours',
  path: ['endTime']
})

type ReservationForm = z.infer<typeof reservationSchema>

const isSunday = () => {
  const today = new Date()
  return today.getDay() === 0
}

export default function AdminDashboard() {
  const [rooms, setRooms] = useState<Room[]>([])
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [allReservations, setAllReservations] = useState<Reservation[]>([])
  const [studentNames, setStudentNames] = useState<Record<string, string>>({})
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [editingReservation, setEditingReservation] = useState<Reservation | null>(null)
  const [startDate, setStartDate] = useState<string>('')
  const [endDate, setEndDate] = useState<string>('')
  const [selectedBlocks, setSelectedBlocks] = useState<number[]>([])
  const [selectedRoomId, setSelectedRoomId] = useState<string>('')
  const [selectedReservations, setSelectedReservations] = useState<string[]>([])
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [isAnnouncementDialogOpen, setIsAnnouncementDialogOpen] = useState(false)
  const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null)
  const [announcementMessage, setAnnouncementMessage] = useState('')
  const [allRooms, setAllRooms] = useState<ManagedRoom[]>([])
  const [isRoomDialogOpen, setIsRoomDialogOpen] = useState(false)
  const [editingRoom, setEditingRoom] = useState<ManagedRoom | null>(null)
  const [roomFormData, setRoomFormData] = useState({
    name: '',
    description: '',
    capacity: 1
  })
  const router = useRouter()

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    setValue,
    watch
  } = useForm<ReservationForm>({
    resolver: zodResolver(reservationSchema),
  })

  const watchedRoomId = watch('room_id')

  useEffect(() => {
    loadData()
    
    const interval = setInterval(() => {
      loadData()
    }, 60000)
    
    return () => clearInterval(interval)
  }, [])

  const loadData = async () => {
    try {
      const roomsData = await getRooms()
      setRooms(roomsData)
      
      const allManagedRooms = getAllRooms()
      setAllRooms(allManagedRooms)
      
      const allAnnouncements = getAllAnnouncements()
      setAnnouncements(allAnnouncements)
      
      const allReservations = getAllStoredReservations().map(reservation => ({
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
          name: roomsData.find(room => room.id === reservation.room_id)?.name || 'Study room',
          capacity: roomsData.find(room => room.id === reservation.room_id)?.capacity || 1,
        },
      }))
      
      const sortedReservations = allReservations.sort((a, b) => {
        const dateA = new Date(a.created_at).getTime()
        const dateB = new Date(b.created_at).getTime()
        return dateB - dateA
      })
      
      setAllReservations(sortedReservations)
      if (startDate || endDate) {
        applyFilters(sortedReservations)
      } else {
        setReservations(sortedReservations)
      }

      const namesMap: Record<string, string> = {}
      const { getStudentName } = await import('@/lib/auth')
      
      for (const reservation of allReservations) {
        if (reservation.matricula) {
          const name = await getStudentName(reservation.matricula)
          if (name) {
            namesMap[reservation.matricula] = name
          }
        }
      }
      
      setStudentNames(namesMap)
    } catch (error) {
      toast.error('Failed to load data')
    } finally {
      setIsLoading(false)
    }
  }

  const handleSignOut = async () => {
    try {
      toast.success('Signed out successfully')
      router.push('/')
    } catch (error) {
      toast.error('Failed to sign out')
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const getDateFromDateTime = (dateString: string) => {
    return new Date(dateString).toISOString().split('T')[0]
  }

  const getTimeFromDateTime = (dateString: string) => {
    const date = new Date(dateString)
    const hours = date.getHours().toString().padStart(2, '0')
    const minutes = date.getMinutes().toString().padStart(2, '0')
    return `${hours}:${minutes}`
  }

  const onSubmit = async (data: ReservationForm) => {
    try {
      if (!editingReservation && selectedBlocks.length === 0) {
        toast.error('Please select at least one time block')
        return
      }

      const today = new Date()
      const [startHour, startMinute] = data.startTime.split(':').map(Number)
      const [endHour, endMinute] = data.endTime.split(':').map(Number)
      
      const start = new Date(today)
      start.setHours(startHour, startMinute, 0, 0)
      
      const end = new Date(today)
      end.setHours(endHour, endMinute, 0, 0)

      if (!data.startTime || !data.endTime) {
        toast.error('Please select a valid time')
        return
      }

      const conflicts = await checkReservationConflicts(data.room_id, start.toISOString(), end.toISOString())
      if (conflicts.length > 0 && !editingReservation) {
        toast.error('A reservation already exists for this time slot')
        return
      }

      if (editingReservation) {
        const updated = await updateReservation(editingReservation.id, {
          room_id: data.room_id,
          matricula: data.matricula,
          fullName: '',
          partySize: 1,
          start: start.toISOString(),
          end: end.toISOString(),
        })

        if (updated) {
          toast.success('Reservation updated successfully')
          setIsEditDialogOpen(false)
          setEditingReservation(null)
          setSelectedBlocks([])
          reset()
          loadData()
        } else {
          toast.error('Failed to update reservation')
        }
      } else {
        await createReservation(
          data.room_id,
          data.matricula,
          '',
          1,
          start.toISOString(),
          end.toISOString()
        )

        toast.success('Reservation created successfully')
        setIsDialogOpen(false)
        reset()
        loadData()
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to process reservation')
    }
  }

  const handleEdit = (reservation: Reservation) => {
    setEditingReservation(reservation)
    setValue('room_id', reservation.room_id)
    setValue('matricula', reservation.matricula || '')
    setValue('startTime', getTimeFromDateTime(reservation.start))
    setValue('endTime', getTimeFromDateTime(reservation.end))
    setIsEditDialogOpen(true)
  }

  const handleCancel = async (reservationId: string) => {
    if (!confirm('Are you sure you want to cancel this reservation?')) {
      return
    }

    try {
      await cancelReservation(reservationId)
      toast.success('Reservation cancelled successfully')
      loadData()
    } catch (error) {
      toast.error('Failed to cancel reservation')
    }
  }

  const handleToggleReservation = (reservationId: string) => {
    setSelectedReservations(prev => 
      prev.includes(reservationId)
        ? prev.filter(id => id !== reservationId)
        : [...prev, reservationId]
    )
  }

  const handleSelectAll = () => {
    if (selectedReservations.length === reservations.length) {
      setSelectedReservations([])
    } else {
      setSelectedReservations(reservations.map(r => r.id))
    }
  }

  const handleDeleteSelected = async () => {
    if (selectedReservations.length === 0) {
      toast.error('No reservations selected')
      return
    }

    if (!confirm(`Are you sure you want to delete ${selectedReservations.length} reservation(s)? This action cannot be undone.`)) {
      return
    }

    try {
      for (const reservationId of selectedReservations) {
        deleteReservation(reservationId)
      }
      toast.success(`${selectedReservations.length} reservation(s) deleted successfully`)
      setSelectedReservations([])
      loadData()
    } catch (error) {
      toast.error('Failed to delete reservations')
    }
  }

  const applyFilters = (reservationsToFilter: Reservation[]) => {
    let filtered = [...reservationsToFilter]
    
    if (startDate) {
      const filterStartDate = new Date(startDate + 'T00:00:00')
      filtered = filtered.filter(r => {
        const reservationEnd = new Date(r.end)
        const reservationEndDate = new Date(reservationEnd.getFullYear(), reservationEnd.getMonth(), reservationEnd.getDate())
        const filterStartDateOnly = new Date(filterStartDate.getFullYear(), filterStartDate.getMonth(), filterStartDate.getDate())
        return reservationEndDate >= filterStartDateOnly
      })
    }
    
    if (endDate) {
      const filterEndDate = new Date(endDate + 'T23:59:59.999')
      filtered = filtered.filter(r => {
        const reservationStart = new Date(r.start)
        const reservationStartDate = new Date(reservationStart.getFullYear(), reservationStart.getMonth(), reservationStart.getDate())
        const filterEndDateOnly = new Date(filterEndDate.getFullYear(), filterEndDate.getMonth(), filterEndDate.getDate())
        return reservationStartDate <= filterEndDateOnly
      })
    }
    
    setReservations(filtered)
  }

  useEffect(() => {
    if (allReservations.length > 0) {
      applyFilters(allReservations)
    }
  }, [startDate, endDate])

  useEffect(() => {
    if (isDialogOpen) {
      setSelectedBlocks([])
      setSelectedRoomId('')
      setValue('startTime', '')
      setValue('endTime', '')
    }
  }, [isDialogOpen, setValue])

  useEffect(() => {
    if (watchedRoomId) {
      setSelectedRoomId(watchedRoomId)
      setSelectedBlocks([])
      setValue('startTime', '')
      setValue('endTime', '')
    }
  }, [watchedRoomId, setValue])

  const handleExportCSV = async () => {
    try {
      const { getStudentByMatricula } = await import('@/lib/students')
      
      const headers = [
        'Reservation ID',
        'Study Room',
        'Student ID',
        'Student Name',
        'Level',
        'Program',
        'Department',
        'Student Status',
        'Start Date',
        'Start Time',
        'End Date',
        'End Time',
        'Duration',
        'Reservation Status',
        'Created At'
      ]
      
      const rows = await Promise.all(reservations.map(async r => {
        const startDate = new Date(r.start)
        const endDate = new Date(r.end)
        const createdDate = new Date(r.created_at)
        
        let studentInfo = {
          level: 'N/A',
          program: 'N/A',
          department: 'N/A',
          status: 'N/A'
        }
        
        if (r.matricula) {
          try {
            const student = await getStudentByMatricula(r.matricula)
            if (student) {
              studentInfo = {
                level: student.cve_nivel || 'N/A',
                program: student.cve_programa || 'N/A',
                department: student.cve_departamento || 'N/A',
                status: student.activo ? 'Active' : 'Inactive'
              }
            }
          } catch (error) {
            console.error(`Error retrieving student information for ${r.matricula}:`, error)
          }
        }
        
        const durationMs = endDate.getTime() - startDate.getTime()
        const durationMinutes = Math.floor(durationMs / (1000 * 60))
        const hours = Math.floor(durationMinutes / 60)
        const minutes = durationMinutes % 60
        const durationText = hours > 0
          ? `${hours} hour${hours > 1 ? 's' : ''} ${minutes > 0 ? `${minutes} minute${minutes > 1 ? 's' : ''}` : ''}`.trim()
          : `${minutes} minute${minutes > 1 ? 's' : ''}`
        
        return [
          r.id,
          r.room?.name || 'N/A',
          r.matricula || 'N/A',
          (r.matricula && studentNames[r.matricula]) || r.fullName || 'N/A',
          studentInfo.level,
          studentInfo.program,
          studentInfo.department,
          studentInfo.status,
          startDate.toLocaleDateString('en-US'),
          startDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
          endDate.toLocaleDateString('en-US'),
          endDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
          durationText,
          (() => {
            if (r.status === 'active') return 'Active'
            if (r.status === 'cancelled') return 'Cancelled'
            const now = new Date()
            const start = new Date(r.start)
            return start > now ? 'Pending' : 'Completed'
          })(),
          createdDate.toLocaleString('en-US')
        ]
      }))

      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      ].join('\n')

      const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' })
      const link = document.createElement('a')
      const url = URL.createObjectURL(blob)
      link.setAttribute('href', url)
      
      const startDateSuffix = startDate ? `_from_${startDate}` : ''
      const endDateSuffix = endDate ? `_to_${endDate}` : ''
      link.setAttribute('download', `reservations${startDateSuffix}${endDateSuffix}_${new Date().toISOString().split('T')[0]}.csv`)
      link.style.visibility = 'hidden'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      toast.success(`File exported successfully (${reservations.length} reservations)`)
    } catch (error) {
      console.error('Export error:', error)
      toast.error('Failed to export file')
    }
  }

  const getRoomAvailability = (roomId: string) => {
    const now = new Date()
    const activeReservations = reservations.filter(r => 
      r.room_id === roomId && 
      r.status === 'active' &&
      new Date(r.start) <= now &&
      new Date(r.end) >= now
    )
    return activeReservations.length === 0
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#FFCD00] mx-auto"></div>
          <p className="mt-2 text-gray-600">Cargando dashboard...</p>
        </div>
      </div>
    )
  }

  const selectedRoom = rooms.find(r => r.id === watchedRoomId)
  
  const generateTimeBlocks = () => {
    const blocks: { time: string; index: number }[] = []
    for (let hour = 7; hour < 21; hour++) {
      blocks.push({
        time: `${hour.toString().padStart(2, '0')}:00`,
        index: hour - 7
      })
    }
    return blocks
  }

  const getRoomReservations = (roomId: string): Reservation[] => {
    return allReservations.filter(r => r.room_id === roomId && r.status === 'active')
  }

  const isBlockAvailable = (blockIndex: number, roomId: string): boolean => {
    if (isSunday()) return false
    
    const today = new Date()
    const currentHour = today.getHours()
    const blockHour = blockIndex + 7
    
    if (blockHour < currentHour) return false
    
    const startTime = `${blockHour.toString().padStart(2, '0')}:00`
    const endTime = `${(blockHour + 1).toString().padStart(2, '0')}:00`
    
    const todayISO = today.toISOString().split('T')[0]
    const startISO = `${todayISO}T${startTime}:00`
    const endISO = `${todayISO}T${endTime}:00`
    
    const roomReservations = getRoomReservations(roomId)
    
    const hasConflict = roomReservations.some(reservation => {
      const reservationStart = new Date(reservation.start)
      const reservationEnd = new Date(reservation.end)
      const blockStart = new Date(startISO)
      const blockEnd = new Date(endISO)
      
      return blockStart < reservationEnd && blockEnd > reservationStart
    })
    
    return !hasConflict
  }

  const canSelectBlock = (blockIndex: number): boolean => {
    if (!selectedRoomId) return false
    if (!isBlockAvailable(blockIndex, selectedRoomId)) return false
    if (selectedBlocks.includes(blockIndex)) return true
    
    if (selectedBlocks.length === 0) return true
    if (selectedBlocks.length === 1) {
      return Math.abs(blockIndex - selectedBlocks[0]) === 1
    }
    return selectedBlocks.includes(blockIndex)
  }

  const handleBlockClick = (blockIndex: number) => {
    if (!selectedRoomId) return
    if (!isBlockAvailable(blockIndex, selectedRoomId)) return
    
    setSelectedBlocks(prev => {
      if (prev.includes(blockIndex)) {
        const newSelection = prev.filter(idx => idx !== blockIndex)
        updateTimesFromBlocks(newSelection)
        return newSelection
      }
      
      if (prev.length >= 2) {
        const newSelection = [blockIndex]
        updateTimesFromBlocks(newSelection)
        return newSelection
      }
      
      if (prev.length === 1) {
        const firstBlock = prev[0]
        if (Math.abs(blockIndex - firstBlock) === 1) {
          const newSelection = [Math.min(firstBlock, blockIndex), Math.max(firstBlock, blockIndex)]
          updateTimesFromBlocks(newSelection)
          return newSelection
        } else {
          const newSelection = [blockIndex]
          updateTimesFromBlocks(newSelection)
          return newSelection
        }
      }
      
      const newSelection = [blockIndex]
      updateTimesFromBlocks(newSelection)
      return newSelection
    })
  }

  const updateTimesFromBlocks = (blocks: number[]) => {
    if (blocks.length === 0) {
      setValue('startTime', '')
      setValue('endTime', '')
      return
    }
    
    const sortedBlocks = [...blocks].sort((a, b) => a - b)
    const startTime = `${(sortedBlocks[0] + 7).toString().padStart(2, '0')}:00`
    const endTime = `${(sortedBlocks[sortedBlocks.length - 1] + 8).toString().padStart(2, '0')}:00`
    
    setValue('startTime', startTime, { shouldValidate: true })
    setValue('endTime', endTime, { shouldValidate: true })
  }

  const handleCreateAnnouncement = () => {
    setEditingAnnouncement(null)
    setAnnouncementMessage('')
    setIsAnnouncementDialogOpen(true)
  }

  const handleEditAnnouncement = (announcement: Announcement) => {
    setEditingAnnouncement(announcement)
    setAnnouncementMessage(announcement.message)
    setIsAnnouncementDialogOpen(true)
  }

  const handleSaveAnnouncement = () => {
    if (!announcementMessage.trim()) {
      toast.error('The message cannot be empty')
      return
    }

    try {
      if (editingAnnouncement) {
        updateAnnouncement(editingAnnouncement.id, { message: announcementMessage })
        toast.success('Announcement updated successfully')
      } else {
        createAnnouncement(announcementMessage)
        toast.success('Announcement created successfully')
      }
      setIsAnnouncementDialogOpen(false)
      setAnnouncementMessage('')
      setEditingAnnouncement(null)
      loadData()
    } catch (error) {
      toast.error('Failed to save announcement')
    }
  }

  const handleToggleAnnouncement = (announcementId: string) => {
    const announcement = announcements.find(a => a.id === announcementId)
    if (!announcement) return

    updateAnnouncement(announcementId, { active: !announcement.active })
    toast.success(`Announcement ${announcement.active ? 'deactivated' : 'activated'} successfully`)
    loadData()
  }

  const handleDeleteAnnouncement = (announcementId: string) => {
    if (!confirm('Are you sure you want to delete this announcement?')) {
      return
    }

    try {
      deleteAnnouncement(announcementId)
      toast.success('Announcement deleted successfully')
      loadData()
    } catch (error) {
      toast.error('Failed to delete announcement')
    }
  }

  const handleCreateRoom = () => {
    setEditingRoom(null)
    setRoomFormData({ name: '', description: '', capacity: 1 })
    setIsRoomDialogOpen(true)
  }

  const handleEditRoom = (room: ManagedRoom) => {
    setEditingRoom(room)
    setRoomFormData({
      name: room.name,
      description: room.description || '',
      capacity: room.capacity
    })
    setIsRoomDialogOpen(true)
  }

  const handleSaveRoom = () => {
    if (!roomFormData.name.trim()) {
      toast.error('Study room name is required')
      return
    }

    if (roomFormData.capacity < 1) {
      toast.error('Capacity must be at least 1')
      return
    }

    try {
      if (editingRoom) {
        updateRoom(editingRoom.id, {
          name: roomFormData.name,
          description: roomFormData.description || undefined,
          capacity: roomFormData.capacity
        })
        toast.success('Study room updated successfully')
      } else {
        createRoom(
          roomFormData.name,
          roomFormData.description,
          roomFormData.capacity
        )
        toast.success('Study room created successfully')
      }
      setIsRoomDialogOpen(false)
      setRoomFormData({ name: '', description: '', capacity: 1 })
      setEditingRoom(null)
      loadData()
    } catch (error) {
      toast.error('Failed to save study room')
    }
  }

  const handleToggleRoomActive = (roomId: string) => {
    const room = allRooms.find(r => r.id === roomId)
    if (!room) return

    toggleRoomActive(roomId)
    toast.success(`Study room ${room.active ? 'deactivated' : 'activated'} successfully`)
    loadData()
  }

  const handleDeleteRoom = (roomId: string) => {
    const room = allRooms.find(r => r.id === roomId)
    if (!room) return

    if (!confirm(`Are you sure you want to delete the study room "${room.name}"? This action cannot be undone.`)) {
      return
    }

    try {
      deleteRoom(roomId)
      toast.success('Study room deleted successfully')
      loadData()
    } catch (error) {
      toast.error('Failed to delete study room')
    }
  }

  return (
    <AdminAuthGuard>
      <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-20">
            <div className="flex items-center space-x-4">
              <div className="relative w-16 h-16">
                <Image
                  src="/cetys-logo.jpg"
                  alt="CETYS University"
                  fill
                  sizes="64px"
                  className="object-contain"
                />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-black">
                  Admin Panel
                </h1>
                <p className="text-sm text-gray-600">
                  CETYS Reservation Management
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <Button 
                variant="outline" 
                onClick={() => router.push('/admin-whitelist')}
                className="border-[#FFCD00] text-black hover:bg-[#FFCD00] px-6 py-2"
              >
                <Users className="h-4 w-4 mr-2" />
                Student List
              </Button>
              <Button 
                variant="outline" 
                onClick={handleSignOut}
                className="border-gray-300 text-gray-700 hover:bg-gray-50 px-6 py-2"
              >
                <LogOut className="h-4 w-4 mr-2" />
                Sign Out
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card className="border-gray-200 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">
                Total Study Rooms
              </CardTitle>
              <MapPin className="h-4 w-4 text-[#FFCD00]" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-black">{allRooms.length}</div>
              <p className="text-xs text-gray-500">
                Registered study rooms ({rooms.length} active)
              </p>
            </CardContent>
          </Card>

          <Card className="border-gray-200 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">
                Available Study Rooms
              </CardTitle>
              <div className="h-4 w-4 bg-[#22C55E] rounded-full"></div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-[#22C55E]">
                {rooms.filter(room => getRoomAvailability(room.id)).length}
              </div>
              <p className="text-xs text-gray-500">
                Available now
              </p>
            </CardContent>
          </Card>

          <Card className="border-gray-200 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">
                Active Reservations
              </CardTitle>
              <Calendar className="h-4 w-4 text-[#FFCD00]" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-black">
                {reservations.filter(r => {
                  if (r.status !== 'active') return false
                  const now = new Date()
                  const start = new Date(r.start)
                  const end = new Date(r.end)
                  return now >= start && now <= end
                }).length}
              </div>
              <p className="text-xs text-gray-500">
                Reservations in progress
              </p>
            </CardContent>
          </Card>

          <Card className="border-gray-200 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">
                Total Reservations
              </CardTitle>
              <FileText className="h-4 w-4 text-[#FFCD00]" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-black">{reservations.length}</div>
              <p className="text-xs text-gray-500">
                All reservations
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <h2 className="text-2xl font-bold text-black">Reservations</h2>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex gap-2 items-end">
              <div className="flex flex-col">
                <Label htmlFor="startDate" className="text-xs text-gray-500 mb-1">From</Label>
                <Input
                  id="startDate"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-40"
                />
              </div>
              <div className="flex flex-col">
                <Label htmlFor="endDate" className="text-xs text-gray-500 mb-1">To</Label>
                <Input
                  id="endDate"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-40"
                />
              </div>
              {(startDate || endDate) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setStartDate('')
                    setEndDate('')
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
            <Button
              variant="outline"
              onClick={handleExportCSV}
              className="border-[#22C55E] text-[#22C55E] hover:bg-[#22C55E] hover:text-white"
              disabled={reservations.length === 0}
            >
              <FileText className="h-4 w-4 mr-2" />
              Export CSV ({reservations.length})
            </Button>
            {selectedReservations.length > 0 && (
              <Button
                variant="outline"
                onClick={handleDeleteSelected}
                className="border-red-500 text-red-500 hover:bg-red-500 hover:text-white"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete ({selectedReservations.length})
              </Button>
            )}
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-[#FFCD00] hover:bg-[#E6B800] text-black">
                <Plus className="h-4 w-4 mr-2" />
                New Reservation
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>New Reservation</DialogTitle>
                <DialogDescription>
                  Create a new study room reservation
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="room_id">Study Room</Label>
                  <Select onValueChange={(value) => setValue('room_id', value)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a study room" />
                    </SelectTrigger>
                    <SelectContent>
                      {rooms.map((room) => (
                        <SelectItem key={room.id} value={room.id}>
                          {room.name} (Capacity: {room.capacity})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.room_id && (
                    <p className="text-sm text-red-600">{errors.room_id.message}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="matricula">Student ID</Label>
                  <Input
                    id="matricula"
                    placeholder="Ej: 2024001234"
                    {...register('matricula')}
                    className="uppercase"
                  />
                  {errors.matricula && (
                    <p className="text-sm text-red-600">{errors.matricula.message}</p>
                  )}
                </div>


                {selectedRoomId && (
                <div className="space-y-2">
                    <Label>Select a time (maximum 2 consecutive hours)</Label>
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                      {generateTimeBlocks().map((block) => {
                        const isAvailable = isBlockAvailable(block.index, selectedRoomId)
                        const isSelected = selectedBlocks.includes(block.index)
                        const canSelect = canSelectBlock(block.index)

                        const hour = block.index + 7
                        const formattedTime = hour === 12
                          ? '12:00 PM'
                          : hour > 12
                            ? `${hour - 12}:00 PM`
                            : `${hour}:00 AM`

                        return (
                          <button
                            key={block.index}
                            type="button"
                            onClick={() => handleBlockClick(block.index)}
                            disabled={!canSelect}
                            className={`
                              w-full aspect-square flex items-center justify-center text-center
                              p-3 rounded-lg border-2 text-sm font-medium transition-all
                              ${isSelected
                                ? 'bg-[#22C55E] text-white border-[#16A34A] shadow-md hover:bg-[#16A34A]'
                                : isAvailable && canSelect
                                  ? 'bg-white text-gray-700 border-gray-300 hover:border-[#22C55E] hover:bg-green-50 cursor-pointer'
                                  : 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed opacity-50'
                              }
                            `}
                          >
                            {formattedTime}
                          </button>
                        )
                      })}
                    </div>
                    {selectedBlocks.length > 0 && (
                      <div className="mt-2 text-sm text-gray-700">
                        <p className="font-medium">Selected time:</p>
                        <p>
                          {(() => {
                            const sorted = [...selectedBlocks].sort((a, b) => a - b)
                            const start = sorted[0] + 7
                            const end = sorted[sorted.length - 1] + 8
                            const formattedStart = start === 12
                              ? '12:00 PM'
                              : start > 12
                                ? `${start - 12}:00 PM`
                                : `${start}:00 AM`
                            const formattedEnd = end === 12
                              ? '12:00 PM'
                              : end > 12
                                ? `${end - 12}:00 PM`
                                : `${end}:00 AM`
                            return `${formattedStart} - ${formattedEnd} (${sorted.length} hour${sorted.length > 1 ? 's' : ''})`
                          })()}
                        </p>
                      </div>
                    )}
                    {(errors.startTime || errors.endTime) && (
                      <p className="text-sm text-red-600">
                        {errors.startTime?.message || errors.endTime?.message || 'Select a valid time.'}
                    </p>
                  )}
                    <p className="text-xs text-gray-500">
                      Available blocks are green. Select up to 2 consecutive blocks.
                    </p>
                </div>
                )}

                <input type="hidden" {...register('startTime')} />
                <input type="hidden" {...register('endTime')} />

                <div className="flex justify-end space-x-2 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setIsDialogOpen(false)
                      reset()
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="bg-[#FFCD00] hover:bg-[#E6B800] text-black">
                    Create Reservation
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
          </div>
        </div>

        <Card className="mb-8 border-gray-200 shadow-sm">
          <CardHeader>
            <CardTitle className="text-black">All Reservations</CardTitle>
            <CardDescription>
              Complete list of reservations (active and cancelled)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {reservations.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                No reservations found
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-3 px-4 text-sm font-medium text-gray-700 w-12">
                        <input
                          type="checkbox"
                          checked={selectedReservations.length === reservations.length && reservations.length > 0}
                          onChange={handleSelectAll}
                          className="w-4 h-4 text-[#22C55E] bg-gray-100 border-gray-300 rounded focus:ring-[#22C55E] focus:ring-2 cursor-pointer"
                        />
                      </th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-gray-700">Study Room</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-gray-700">Student ID</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-gray-700">Name</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-gray-700">Start</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-gray-700">End</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-gray-700">Status</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-gray-700">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reservations.map((reservation) => (
                      <tr key={reservation.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={selectedReservations.includes(reservation.id)}
                            onChange={() => handleToggleReservation(reservation.id)}
                            className="w-4 h-4 text-[#22C55E] bg-gray-100 border-gray-300 rounded focus:ring-[#22C55E] focus:ring-2 cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-900">
                          {reservation.room?.name || 'N/A'}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-900">
                          {reservation.matricula || 'N/A'}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-900">
                          {reservation.matricula && studentNames[reservation.matricula] 
                            ? studentNames[reservation.matricula] 
                            : reservation.fullName || 'N/A'}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-900">
                          {formatDate(reservation.start)}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-900">
                          {formatDate(reservation.end)}
                        </td>
                        <td className="py-3 px-4">
                          <Badge 
                            variant="secondary" 
                            className={
                              reservation.status === 'active' 
                                ? 'bg-[#DCFCE7] text-[#16A34A]' 
                                : reservation.status === 'cancelled'
                                  ? 'bg-[#FEE2E2] text-[#DC2626]'
                                  : (() => {
                                      const now = new Date()
                                      const start = new Date(reservation.start)
                                      const isPending = start > now
                                      return isPending 
                                        ? 'bg-[#FEF3C7] text-[#D97706]'
                                        : 'bg-[#E0E7FF] text-[#4F46E5]'
                                    })()
                            }
                          >
                            {reservation.status === 'active' 
                              ? 'Active'
                              : reservation.status === 'cancelled' 
                                ? 'Cancelled'
                                : (() => {
                                    const now = new Date()
                                    const start = new Date(reservation.start)
                                    return start > now ? 'Pending' : 'Completed'
                                  })()}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex space-x-2">
                            {(() => {
                              if (reservation.status === 'cancelled') return null
                              
                              const now = new Date()
                              const start = new Date(reservation.start)
                              const end = new Date(reservation.end)
                              const isActive = reservation.status === 'active' && now >= start && now <= end
                              const isPending = start > now
                              
                              if (isActive || isPending) {
                                return (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleEdit(reservation)}
                                  className="h-8 w-8 p-0"
                                >
                                  <Edit className="h-4 w-4 text-blue-600" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleCancel(reservation.id)}
                                  className="h-8 w-8 p-0"
                                      title="Cancel reservation"
                                >
                                      <X className="h-4 w-4 text-orange-600" />
                                </Button>
                              </>
                                )
                              }
                              return null
                            })()}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="mb-8 border-gray-200 shadow-sm">
          <CardHeader>
            <div className="flex justify-between items-center">
              <div>
                <CardTitle className="text-black flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-[#FFCD00]" />
                  Study Rooms
                </CardTitle>
                <CardDescription>
                  Manage study rooms available for reservations
                </CardDescription>
              </div>
              <Button
                onClick={handleCreateRoom}
                className="bg-[#FFCD00] hover:bg-[#E6B800] text-black"
              >
                <Plus className="h-4 w-4 mr-2" />
                New Study Room
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {allRooms.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                No study rooms found. Create one to get started.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-3 px-4 text-sm font-medium text-gray-700">Name</th>
                      <th className="text-left py-3 px-4 text-sm font-medium text-gray-700">Description</th>
                      <th className="text-center py-3 px-4 text-sm font-medium text-gray-700">Capacity</th>
                      <th className="text-center py-3 px-4 text-sm font-medium text-gray-700">Status</th>
                      <th className="text-right py-3 px-4 text-sm font-medium text-gray-700">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allRooms.map((room) => (
                      <tr key={room.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 px-4">
                          <div className="font-medium text-gray-900">{room.name}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-sm text-gray-600">
                            {room.description || <span className="text-gray-400">No description</span>}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1 text-sm text-gray-700">
                            <Users className="h-4 w-4" />
                            {room.capacity} {room.capacity === 1 ? 'person' : 'people'}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge
                            variant={room.active ? 'default' : 'secondary'}
                            className={room.active ? 'bg-green-500' : 'bg-gray-400'}
                          >
                            {room.active ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleEditRoom(room)}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleToggleRoomActive(room.id)}
                              className={room.active ? 'border-yellow-500 text-yellow-600' : 'border-green-500 text-green-600'}
                            >
                              {room.active ? 'Deactivate' : 'Activate'}
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleDeleteRoom(room.id)}
                              className="border-red-500 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="mb-8 border-gray-200 shadow-sm">
          <CardHeader>
            <div className="flex justify-between items-center">
              <div>
                <CardTitle className="text-black flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-[#FFCD00]" />
                  Announcements
                </CardTitle>
                <CardDescription>
                  Manage announcements shown in the student view
                </CardDescription>
              </div>
              <Button
                onClick={handleCreateAnnouncement}
                className="bg-[#FFCD00] hover:bg-[#E6B800] text-black"
              >
                <Plus className="h-4 w-4 mr-2" />
                New Announcement
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {announcements.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                No announcements found. Create one to show it in the student view.
              </div>
            ) : (
              <div className="space-y-3">
                {announcements.map((announcement) => (
                  <div
                    key={announcement.id}
                    className={`p-4 border-2 rounded-lg ${
                      announcement.active
                        ? 'border-yellow-300 bg-yellow-50'
                        : 'border-gray-200 bg-gray-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <AlertTriangle className={`h-5 w-5 ${
                            announcement.active ? 'text-yellow-600' : 'text-gray-400'
                          }`} />
                          <Badge
                            variant={announcement.active ? 'default' : 'secondary'}
                            className={announcement.active ? 'bg-yellow-500' : ''}
                          >
                            {announcement.active ? 'Active' : 'Inactive'}
                          </Badge>
                        </div>
                        <p className="text-gray-800 whitespace-pre-wrap">{announcement.message}</p>
                        <p className="text-xs text-gray-500 mt-2">
                          Created: {new Date(announcement.created_at).toLocaleString('en-US')}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleEditAnnouncement(announcement)}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleToggleAnnouncement(announcement.id)}
                          className={announcement.active ? 'border-yellow-500 text-yellow-600' : 'border-green-500 text-green-600'}
                        >
                          {announcement.active ? 'Deactivate' : 'Activate'}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDeleteAnnouncement(announcement.id)}
                          className="border-red-500 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Edit Reservation</DialogTitle>
              <DialogDescription>
                Update reservation details
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit_room_id">Study Room</Label>
                <Select 
                  value={watch('room_id')} 
                  onValueChange={(value) => setValue('room_id', value)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a study room" />
                  </SelectTrigger>
                  <SelectContent>
                    {rooms.map((room) => (
                      <SelectItem key={room.id} value={room.id}>
                        {room.name} (Capacity: {room.capacity})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.room_id && (
                  <p className="text-sm text-red-600">{errors.room_id.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit_matricula">Student ID</Label>
                <Input
                  id="edit_matricula"
                  placeholder="Ej: 2024001234"
                  {...register('matricula')}
                  className="uppercase"
                />
                {errors.matricula && (
                  <p className="text-sm text-red-600">{errors.matricula.message}</p>
                )}
              </div>


              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit_startTime">Start Time</Label>
                  <Input
                    id="edit_startTime"
                    type="time"
                    {...register('startTime')}
                  />
                  {errors.startTime && (
                    <p className="text-sm text-red-600">{errors.startTime.message}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit_endTime">End Time</Label>
                  <Input
                    id="edit_endTime"
                    type="time"
                    {...register('endTime')}
                  />
                  {errors.endTime && (
                    <p className="text-sm text-red-600">{errors.endTime.message}</p>
                  )}
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsEditDialogOpen(false)
                    setEditingReservation(null)
                    reset()
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" className="bg-[#FFCD00] hover:bg-[#E6B800] text-black">
                  Save Changes
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </main>
    </div>
    </AdminAuthGuard>
  )
}
