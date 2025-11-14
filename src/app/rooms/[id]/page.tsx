'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { getReservations, createReservation, getRoomById, checkMatriculaConflicts } from '@/lib/reservations'
import { updateReservationStatuses } from '@/lib/rooms'
import { Room, Reservation } from '@/lib/reservations'
import { ArrowLeft, MapPin, Users, Calendar, Clock, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'
import { CETYS_CLASSES } from '@/lib/cetys-colors'

const isLibraryOpen = (hora: string) => {
  const [horas, minutos] = hora.split(':').map(Number)
  const horaDecimal = horas + minutos / 60
  
  // Library hours: 7:00 AM to 9:00 PM.
  return horaDecimal >= 7.0 && horaDecimal <= 21.0
}

const isSunday = () => {
  const hoy = new Date()
  return hoy.getDay() === 0 // Sunday = 0
}

const createReservationSchema = () => z.object({
  matricula: z.string().min(1, 'Student ID is required').max(20, 'Student ID is too long'),
  horaInicio: z.string().min(1, 'Start time is required'),
  horaFin: z.string().min(1, 'End time is required'),
}).refine((data) => {
  const horaInicio = data.horaInicio
  const horaFin = data.horaFin
  return horaFin > horaInicio
}, {
  message: "End time must be after start time",
  path: ["horaFin"]
}).refine((data) => {
  if (isSunday()) {
    return false
  }
  return true
}, {
  message: "The library is closed on Sundays",
  path: ["horaInicio"]
}).refine((data) => {
  if (!isLibraryOpen(data.horaInicio)) {
    return false
  }
  return true
}, {
  message: "Start time must be between 7:00 AM and 9:00 PM",
  path: ["horaInicio"]
}).refine((data) => {
  if (!isLibraryOpen(data.horaFin)) {
    return false
  }
  return true
}, {
  message: "End time must be between 7:00 AM and 9:00 PM",
  path: ["horaFin"]
}).refine((data) => {
  const inicio = new Date(`2000-01-01T${data.horaInicio}`)
  const fin = new Date(`2000-01-01T${data.horaFin}`)
  const duracionHoras = (fin.getTime() - inicio.getTime()) / (1000 * 60 * 60)
  const duracionMinutos = (fin.getTime() - inicio.getTime()) / (1000 * 60)
  
  if (duracionMinutos < 30) {
    return false
  }
  
  return duracionHoras <= 2
}, {
  message: "Reservations must be between 30 minutes and 2 hours",
  path: ["horaFin"]
})

type ReservationForm = z.infer<ReturnType<typeof createReservationSchema>>

export default function RoomDetailPage() {
  const [room, setRoom] = useState<Room | null>(null)
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [selectedBlocks, setSelectedBlocks] = useState<number[]>([])
  const [verificationStep, setVerificationStep] = useState<'select-time' | 'matricula' | 'code' | 'verified'>('select-time')
  const [verificationCode, setVerificationCode] = useState('')
  const [isSendingCode, setIsSendingCode] = useState(false)
  const [isVerifyingCode, setIsVerifyingCode] = useState(false)
  const [matriculaForVerification, setMatriculaForVerification] = useState('')
  const router = useRouter()
  const params = useParams()
  const roomId = params.id as string

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    watch,
    setValue,
  } = useForm<ReservationForm>({
    resolver: zodResolver(createReservationSchema()),
  })

  useEffect(() => {
    const loadRoomData = async () => {
      try {
        console.log('Searching for study room with ID:', roomId)
        const roomData = getRoomById(roomId)
        console.log('Study room data found:', roomData)
        
        updateReservationStatuses()
        
        const reservationsData = await getReservations(roomId)
        console.log('Reservations found:', reservationsData)

        if (!roomData) {
          console.error('Study room not found for ID:', roomId)
          toast.error('Study room not found')
          router.push('/')
          return
        }

        setRoom(roomData)
        setReservations(reservationsData)
        console.log('Data loaded successfully')
      } catch (error) {
        console.error('Error loading data:', error)
        toast.error('Unable to load study room data')
      } finally {
        setIsLoading(false)
      }
    }

    if (roomId) {
      loadRoomData()
    }
    
    const interval = setInterval(() => {
      if (roomId) {
        loadRoomData()
      }
    }, 60000)
    
    return () => clearInterval(interval)
  }, [roomId, router])

  useEffect(() => {
    if (!isDialogOpen) {
      setVerificationStep('select-time')
      setVerificationCode('')
      setMatriculaForVerification('')
      setSelectedBlocks([])
    }
  }, [isDialogOpen])

  const checkTimeConflict = async (matricula: string, selectedBlocks: number[]): Promise<boolean> => {
    if (selectedBlocks.length === 0) return false
    
    try {
      const hoy = new Date()
      const sorted = [...selectedBlocks].sort((a, b) => a - b)
      const horaInicio = sorted[0] + 7
      const horaFin = sorted[sorted.length - 1] + 8
      
      const inicio = new Date(hoy)
      inicio.setHours(horaInicio, 0, 0, 0)
      
      const fin = new Date(hoy)
      fin.setHours(horaFin, 0, 0, 0)
      
      const conflicts = await checkMatriculaConflicts(matricula, inicio.toISOString(), fin.toISOString())
      return conflicts.length > 0
    } catch (error) {
      console.error('Error checking time conflicts:', error)
      return false
    }
  }

  const handleSendVerificationCode = async (matricula: string) => {
    if (selectedBlocks.length === 0) {
      toast.error('Please select a time first')
      return
    }
    
    try {
      const hasConflict = await checkTimeConflict(matricula, selectedBlocks)
      if (hasConflict) {
        toast.error('You already have a reservation at this time. Choose another time or cancel your previous reservation.')
        return
      }
    } catch (error) {
      console.error('Error checking conflicts:', error)
    }
    
    setIsSendingCode(true)
    try {
      const response = await fetch('/api/verification/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ matricula }),
      })
      
      const result = await response.json()
      
      if (!response.ok) {
        toast.error(result.error || 'Unable to send verification code')
        return
      }
      
      setMatriculaForVerification(matricula)
      setVerificationStep('code')
      
      if (result.code) {
        toast.success('Verification code generated')
        toast.info(`Code: ${result.code}`, { duration: 15000 })
        console.log('Verification code:', result.code)
        if (result.warning) {
          console.warn(result.warning)
        }
      } else {
        toast.success('Verification code sent to your institutional email')
      }
    } catch (error) {
      console.error('Error sending verification code:', error)
      toast.error('Unable to send verification code')
    } finally {
      setIsSendingCode(false)
    }
  }
  
  const handleVerifyCode = async () => {
    if (!verificationCode || verificationCode.length !== 6) {
      toast.error('Please enter a 6-digit code')
      return
    }
    
    setIsVerifyingCode(true)
    try {
      const response = await fetch('/api/verification/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          matricula: matriculaForVerification,
          code: verificationCode,
        }),
      })
      
      const result = await response.json()
      
      if (!response.ok) {
        toast.error(result.error || 'Invalid verification code')
        return
      }
      
      setVerificationStep('verified')
      toast.success('Code verified successfully')
    } catch (error) {
      console.error('Error verifying code:', error)
      toast.error('Unable to verify code')
    } finally {
      setIsVerifyingCode(false)
    }
  }

  const onSubmit = async (data: ReservationForm) => {
    if (verificationStep !== 'verified' || data.matricula !== matriculaForVerification) {
      toast.error('Please verify your Student ID first')
      setIsCreating(false)
      return
    }
    setIsCreating(true)
    try {
      if (selectedBlocks.length === 0) {
        toast.error('Please select at least one time block')
        setIsCreating(false)
        return
      }

      if (isSunday()) {
        toast.error('The library is closed on Sundays')
        setIsCreating(false)
        return
      }

      const matriculaValidation = await validateMatricula(data.matricula)
      if (!matriculaValidation.valid) {
        toast.error(matriculaValidation.message || 'Invalid or unauthorized Student ID')
        setIsCreating(false)
        return
      }

      const hoy = new Date()
      const [horaInicio, minutoInicio] = data.horaInicio.split(':').map(Number)
      const [horaFin, minutoFin] = data.horaFin.split(':').map(Number)
      
      const inicio = new Date(hoy)
      inicio.setHours(horaInicio, minutoInicio, 0, 0)
      
      const fin = new Date(hoy)
      fin.setHours(horaFin, minutoFin, 0, 0)

      if (!data.horaInicio || !data.horaFin) {
        toast.error('Please select a valid time')
        setIsCreating(false)
        return
      }

      await createReservation(
        roomId,
        data.matricula,
        '',
        1,
        inicio.toISOString(),
        fin.toISOString()
      )

      toast.success('Reservation created successfully')
      setIsDialogOpen(false)
      setSelectedBlocks([])
      setVerificationStep('matricula')
      setVerificationCode('')
      setMatriculaForVerification('')
      reset()
      
      updateReservationStatuses()
      const updatedReservations = await getReservations(roomId)
      setReservations(updatedReservations)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unable to create reservation'
      toast.error(errorMessage)
    } finally {
      setIsCreating(false)
    }
  }

  const validateMatricula = async (matricula: string): Promise<{ valid: boolean; message?: string }> => {
    try {
      const { verifyMatricula } = await import('@/lib/auth')
      const result = await verifyMatricula(matricula)
      return result
    } catch (error) {
      console.error('Error validating Student ID:', error)
      return { valid: false, message: 'Unable to validate Student ID. Please try again.' }
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const generateTimeBlocks = () => {
    const blocks: { hora: string; index: number }[] = []
    for (let hora = 7; hora < 21; hora++) {
      blocks.push({
        hora: `${hora.toString().padStart(2, '0')}:00`,
        index: hora - 7
      })
    }
    return blocks
  }

  const isBlockAvailable = (blockIndex: number): boolean => {
    if (isSunday()) return false
    
    const hoy = new Date()
    const horaActual = hoy.getHours()
    const horaBloque = blockIndex + 7
    
    // Current-block booking rules: allow the current hour, but not past hours.
    if (horaBloque < horaActual) return false
    
    const horaInicio = `${horaBloque.toString().padStart(2, '0')}:00`
    const horaFin = `${(horaBloque + 1).toString().padStart(2, '0')}:00`
    
    const hoyISO = hoy.toISOString().split('T')[0]
    const inicioISO = `${hoyISO}T${horaInicio}:00`
    const finISO = `${hoyISO}T${horaFin}:00`
    
    const hasConflict = reservations.some(reservation => {
      if (reservation.status === 'cancelled') return false
      
      const resInicio = new Date(reservation.start)
      const resFin = new Date(reservation.end)
      const blockInicio = new Date(inicioISO)
      const blockFin = new Date(finISO)
      
      const isActive = reservation.status === 'active'
      const isFuture = resInicio > hoy
      
      if (!isActive && !isFuture) return false
      
      // Overlap: start1 < end2 && end1 > start2.
      return (blockInicio < resFin && blockFin > resInicio)
    })
    
    return !hasConflict
  }

  const canSelectBlock = (blockIndex: number): boolean => {
    if (!isBlockAvailable(blockIndex)) return false
    if (selectedBlocks.includes(blockIndex)) return true
    
    if (selectedBlocks.length === 0) return true
    if (selectedBlocks.length === 1) {
      return Math.abs(blockIndex - selectedBlocks[0]) === 1
    }
    return selectedBlocks.includes(blockIndex)
  }

  const handleBlockClick = (blockIndex: number) => {
    if (!isBlockAvailable(blockIndex)) return
    
    setSelectedBlocks(prev => {
      if (prev.includes(blockIndex)) {
        const newSelection = prev.filter(idx => idx !== blockIndex)
        updateTimesFromBlocks(newSelection)
        if (newSelection.length === 0) {
          setVerificationStep('select-time')
        }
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
          if (verificationStep === 'select-time') {
            setVerificationStep('matricula')
          }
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
      setValue('horaInicio', '')
      setValue('horaFin', '')
      return
    }
    
    const sortedBlocks = [...blocks].sort((a, b) => a - b)
    const horaInicio = `${(sortedBlocks[0] + 7).toString().padStart(2, '0')}:00`
    const horaFin = `${(sortedBlocks[sortedBlocks.length - 1] + 8).toString().padStart(2, '0')}:00`
    
    setValue('horaInicio', horaInicio, { shouldValidate: true })
    setValue('horaFin', horaFin, { shouldValidate: true })
  }

  useEffect(() => {
    if (isDialogOpen) {
      setSelectedBlocks([])
      setValue('horaInicio', '')
      setValue('horaFin', '')
    }
  }, [isDialogOpen, setValue])

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#FFCD00] mx-auto"></div>
          <p className="mt-2 text-black">Loading study room...</p>
        </div>
      </div>
    )
  }

  if (!room) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-black mb-2">
            Study room not found
          </h3>
          <Button 
            onClick={() => router.push('/')}
            className="bg-[#FFCD00] hover:bg-[#E6B800] text-black"
          >
            Back to Home
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white">
      <header className="bg-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center h-20">
            <div className="flex items-center space-x-4">
              <Button 
                variant="ghost" 
                onClick={() => router.push('/')}
                className="mr-4 text-black hover:bg-gray-100"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
              <div>
                <h1 className="text-2xl font-bold text-black">
                  {room.name}
                </h1>
                <p className="text-sm text-gray-600">
                  Study room reservation - CETYS
                </p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1">
            <Card className="border-gray-200 shadow-sm">
              <CardHeader className="bg-gray-50 rounded-t-lg">
                <CardTitle className="flex items-center text-black">
                  <MapPin className="h-5 w-5 mr-2 text-[#FFCD00]" />
                  Study Room Information
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                <div>
                  <h3 className="font-semibold text-black text-lg">{room.name}</h3>
                  {room.description && (
                    <p className="text-sm text-gray-600 mt-2">{room.description}</p>
                  )}
                </div>
                
                <div className="flex items-center text-sm text-gray-500">
                  <Users className="h-4 w-4 mr-2" />
                  Capacity: {room.capacity} person{room.capacity > 1 ? 's' : ''}
                </div>

                <div className="flex items-center text-sm text-gray-500">
                  <Clock className="h-4 w-4 mr-2" />
                  Hours: 7:00 AM - 9:00 PM
                </div>

                <Badge variant="secondary" className="w-fit bg-[#DCFCE7] text-[#16A34A]">
                  Available
                </Badge>

                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                  <DialogTrigger asChild>
                    <Button className="w-full bg-[#22C55E] hover:bg-[#16A34A] text-white py-3">
                      <Calendar className="h-4 w-4 mr-2" />
                      New Reservation
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-md">
                    <DialogHeader>
                      <DialogTitle>New Reservation</DialogTitle>
                      <DialogDescription>
                        Reserve {room.name}
                      </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                      <input type="hidden" {...register('horaInicio')} />
                      <input type="hidden" {...register('horaFin')} />
                      
                      {verificationStep === 'select-time' && (
                        <div className="space-y-4">
                          <div className="space-y-2">
                            <Label>Select a time (maximum 2 consecutive hours)</Label>
                        {(() => {
                          const now = new Date()
                          const currentReservation = reservations.find(r => {
                            const inicio = new Date(r.start)
                            const fin = new Date(r.end)
                            return now >= inicio && now <= fin
                          })
                          
                          if (currentReservation) {
                            const finReserva = new Date(currentReservation.end)
                            const horaFin = finReserva.getHours()
                            const minutoFin = finReserva.getMinutes()
                            const horaFormateada = horaFin === 12
                              ? `12:${minutoFin.toString().padStart(2, '0')} PM`
                              : horaFin > 12
                                ? `${horaFin - 12}:${minutoFin.toString().padStart(2, '0')} PM`
                                : `${horaFin}:${minutoFin.toString().padStart(2, '0')} AM`
                            
                            return (
                              <div className="mb-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                                <p className="text-sm text-yellow-800">
                                  <strong>⚠️ Study room currently occupied</strong>
                                  <br />
                                  The study room will be available from <strong>{horaFormateada}</strong>.
                                  You can select time blocks after that time.
                                </p>
                              </div>
                            )
                          }
                          return null
                        })()}
                        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                          {generateTimeBlocks().map((block) => {
                            const isAvailable = isBlockAvailable(block.index)
                            const isSelected = selectedBlocks.includes(block.index)
                            const canSelect = canSelectBlock(block.index)
                            
                            const horaNum = block.index + 7
                            const horaFormateada = horaNum === 12 
                              ? '12:00 PM' 
                              : horaNum > 12 
                                ? `${horaNum - 12}:00 PM`
                                : `${horaNum}:00 AM`
                            
                            return (
                              <button
                                key={block.index}
                                type="button"
                                onClick={() => handleBlockClick(block.index)}
                                disabled={!canSelect || isCreating}
                                className={`
                                  w-full aspect-square p-3 rounded-lg border-2 text-sm font-medium transition-all
                                  flex items-center justify-center text-center
                                  ${isSelected 
                                    ? 'bg-[#22C55E] text-white border-[#16A34A] shadow-md hover:bg-[#16A34A]' 
                                    : isAvailable && canSelect
                                      ? 'bg-white text-gray-700 border-gray-300 hover:border-[#22C55E] hover:bg-green-50 cursor-pointer'
                                      : 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed opacity-50'
                                  }
                                `}
                              >
                                {horaFormateada}
                              </button>
                            )
                          })}
                        </div>
                        {selectedBlocks.length > 0 && (
                          <div className="mt-2 p-3 bg-green-50 border border-green-200 rounded-lg">
                            <p className="text-sm text-green-800 mb-3">
                              <strong>Selected time:</strong>{' '}
                              {(() => {
                                const sorted = [...selectedBlocks].sort((a, b) => a - b)
                                const inicio = sorted[0] + 7
                                const fin = sorted[sorted.length - 1] + 8
                                const inicioFormato = inicio === 12 
                                  ? '12:00 PM' 
                                  : inicio > 12 
                                    ? `${inicio - 12}:00 PM`
                                    : `${inicio}:00 AM`
                                const finFormato = fin === 12 
                                  ? '12:00 PM' 
                                  : fin > 12 
                                    ? `${fin - 12}:00 PM`
                                    : `${fin}:00 AM`
                                return `${inicioFormato} - ${finFormato} (${sorted.length} hora${sorted.length > 1 ? 's' : ''})`
                              })()}
                            </p>
                            <Button
                              type="button"
                              onClick={() => {
                                if (selectedBlocks.length >= 1) {
                                  setVerificationStep('matricula')
                                }
                              }}
                              className="w-full bg-[#FFCD00] hover:bg-[#E6B800] text-black"
                            >
                              Continue with this time
                            </Button>
                          </div>
                        )}
                          {errors.horaInicio && (
                            <p className="text-sm text-red-600">{errors.horaInicio.message}</p>
                          )}
                          {errors.horaFin && (
                            <p className="text-sm text-red-600">{errors.horaFin.message}</p>
                          )}
                        <p className="text-xs text-gray-500">
                          Available blocks are green. Select up to 2 consecutive blocks.
                        </p>

                          <div className="bg-gray-50 p-3 rounded-lg">
                            <p className="text-sm text-gray-600">
                              <strong>Library hours:</strong> 7:00 AM - 9:00 PM
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                              Monday to Saturday: 7:00 AM - 9:00 PM | Sunday: Closed
                            </p>
                            <p className="text-xs text-gray-500">
                              Reservations are automatically made for today
                            </p>
                          <p className="text-xs text-amber-600 mt-2 font-medium">
                            ⚠️ Select up to 2 consecutive blocks (2 hours) | You cannot have two reservations at the same time
                          </p>
                        </div>
                          </div>
                        </div>
                      )}
                      
                      {verificationStep === 'matricula' && (
                        <div className="space-y-4">
                          {selectedBlocks.length > 0 && (
                            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                              <p className="text-sm text-green-800">
                                <strong>Selected time:</strong>{' '}
                                {(() => {
                                  const sorted = [...selectedBlocks].sort((a, b) => a - b)
                                  const inicio = sorted[0] + 7
                                  const fin = sorted[sorted.length - 1] + 8
                                  const inicioFormato = inicio === 12 
                                    ? '12:00 PM' 
                                    : inicio > 12 
                                      ? `${inicio - 12}:00 PM`
                                      : `${inicio}:00 AM`
                                  const finFormato = fin === 12 
                                    ? '12:00 PM' 
                                    : fin > 12 
                                      ? `${fin - 12}:00 PM`
                                      : `${fin}:00 AM`
                                  return `${inicioFormato} - ${finFormato}`
                                })()}
                              </p>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setVerificationStep('select-time')
                                }}
                                className="text-xs text-gray-500 mt-2"
                              >
                                Change time
                              </Button>
                            </div>
                          )}
                          
                          <div className="space-y-2">
                            <Label htmlFor="matricula">Student ID</Label>
                            <div className="flex gap-2">
                              <Input
                                id="matricula"
                                placeholder="Example: 2024001234"
                                {...register('matricula')}
                                disabled={isSendingCode || isCreating}
                                className="uppercase flex-1"
                              />
                              <Button
                                type="button"
                                onClick={() => {
                                  const matricula = watch('matricula')
                                  if (!matricula) {
                                    toast.error('Please enter your Student ID')
                                    return
                                  }
                                  if (selectedBlocks.length === 0) {
                                    toast.error('Please select a time first')
                                    return
                                  }
                                  handleSendVerificationCode(matricula)
                                }}
                                disabled={isSendingCode || isCreating}
                                className="bg-[#FFCD00] hover:bg-[#E6B800] text-black"
                              >
                                {isSendingCode ? 'Sending...' : 'Send Code'}
                              </Button>
                            </div>
                            {errors.matricula && (
                              <p className="text-sm text-red-600">{errors.matricula.message}</p>
                            )}
                            <p className="text-xs text-gray-500">
                              A verification code will be sent to your institutional email (e0{watch('matricula') || 'XXXXX'}@cetys.edu.mx)
                            </p>
                          </div>
                        </div>
                      )}
                      
                      {verificationStep === 'code' && (
                        <div className="space-y-4">
                          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                            <p className="text-sm text-blue-800">
                              <strong>Code sent</strong>
                            </p>
                            <p className="text-xs text-blue-600 mt-1">
                              Check your institutional email: <strong>e0{matriculaForVerification}@cetys.edu.mx</strong>
                            </p>
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="verification-code">Verification Code</Label>
                            <div className="flex gap-2">
                              <Input
                                id="verification-code"
                                type="text"
                                placeholder="000000"
                                value={verificationCode}
                                onChange={(e) => {
                                  const value = e.target.value.replace(/\D/g, '').slice(0, 6)
                                  setVerificationCode(value)
                                }}
                                disabled={isVerifyingCode || isCreating}
                                className="text-center text-2xl tracking-widest font-mono"
                                maxLength={6}
                              />
                              <Button
                                type="button"
                                onClick={handleVerifyCode}
                                disabled={isVerifyingCode || isCreating || verificationCode.length !== 6}
                                className="bg-[#22C55E] hover:bg-[#16A34A] text-white"
                              >
                                {isVerifyingCode ? 'Verifying...' : 'Verify'}
                              </Button>
                            </div>
                            <p className="text-xs text-gray-500">
                              Enter the 6-digit code sent to your email
                            </p>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setVerificationStep('matricula')
                                setVerificationCode('')
                              }}
                              className="text-xs text-gray-500"
                            >
                              Change Student ID
                            </Button>
                          </div>

                          <input type="hidden" {...register('matricula')} value={matriculaForVerification} />
                        </div>
                      )}
                      
                      {verificationStep === 'verified' && (
                        <div className="space-y-4">
                          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                            <p className="text-sm text-green-800 flex items-center gap-2 mb-2">
                              <span className="text-green-600">✓</span>
                              <strong>Verified Student ID: {matriculaForVerification}</strong>
                            </p>
                            {selectedBlocks.length > 0 && (
                              <p className="text-sm text-green-700">
                                <strong>Time:</strong>{' '}
                                {(() => {
                                  const sorted = [...selectedBlocks].sort((a, b) => a - b)
                                  const inicio = sorted[0] + 7
                                  const fin = sorted[sorted.length - 1] + 8
                                  const inicioFormato = inicio === 12 
                                    ? '12:00 PM' 
                                    : inicio > 12 
                                      ? `${inicio - 12}:00 PM`
                                      : `${inicio}:00 AM`
                                  const finFormato = fin === 12 
                                    ? '12:00 PM' 
                                    : fin > 12 
                                      ? `${fin - 12}:00 PM`
                                      : `${fin}:00 AM`
                                  return `${inicioFormato} - ${finFormato}`
                                })()}
                              </p>
                            )}
                          </div>
                          <input type="hidden" {...register('matricula')} value={matriculaForVerification} />
                        </div>
                      )}

                      <div className="flex justify-end space-x-2 pt-4">
                        <Button 
                          type="button" 
                          variant="outline" 
                          onClick={() => {
                            setIsDialogOpen(false)
                            setVerificationStep('select-time')
                            setVerificationCode('')
                            setMatriculaForVerification('')
                            setSelectedBlocks([])
                            reset()
                          }}
                          disabled={isCreating}
                        >
                          Cancel
                        </Button>
                        <Button 
                          type="submit" 
                          disabled={isCreating || verificationStep !== 'verified'} 
                          className="bg-[#22C55E] hover:bg-[#16A34A] text-white"
                        >
                          {isCreating ? 'Creating...' : 'Create Reservation'}
                        </Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-2">
            <Card className="border-gray-200 shadow-sm">
              <CardHeader className="bg-gray-50 rounded-t-lg">
                <CardTitle className="text-black">Study Room Reservations</CardTitle>
                <CardDescription>
                  Active and upcoming reservations for this study room
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6">
                {reservations.length === 0 ? (
                  <div className="text-center py-8">
                    <Calendar className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-black mb-2">
                      No reservations
                    </h3>
                    <p className="text-gray-600">
                      This study room is available to reserve.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {reservations.map((reservation) => (
                      <div key={reservation.id} className="flex items-center justify-between p-4 border border-gray-200 rounded-lg bg-gray-50">
                        <div className="flex items-center space-x-4">
                          <div className="flex-shrink-0">
                            <Calendar className="h-5 w-5 text-gray-400" />
                          </div>
                          <div>
                            <p className="font-medium text-black">
                              {formatDate(reservation.start)} - {formatDate(reservation.end)}
                            </p>
                          </div>
                        </div>
                        <Badge 
                          variant="secondary" 
                          className={
                            (() => {
                              const now = new Date()
                              const inicio = new Date(reservation.start)
                              const fin = new Date(reservation.end)
                              
                              if (reservation.status === 'active' && now >= inicio && now <= fin) {
                                return 'bg-[#DCFCE7] text-[#16A34A]'
                              }
                              if (inicio > now) {
                                return 'bg-[#FEF3C7] text-[#D97706]'
                              }
                              if (reservation.status === 'cancelled') {
                                return 'bg-[#FEE2E2] text-[#DC2626]'
                              }
                              return 'bg-[#E0E7FF] text-[#4F46E5]'
                            })()
                          }
                        >
                          {(() => {
                            const now = new Date()
                            const inicio = new Date(reservation.start)
                            
                            if (reservation.status === 'active') {
                              if (inicio > now) {
                                return 'Pending'
                              }
                              return 'Active'
                            }
                            if (reservation.status === 'cancelled') {
                              return 'Cancelled'
                            }
                            if (inicio > now) {
                              return 'Pending'
                            }
                            return 'Completed'
                          })()}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  )
}
