'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AdminAuthGuard } from '@/components/admin-auth-guard'
import { ArrowLeft, Upload, Download, Search, Plus, X, AlertCircle, Edit, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import Image from 'next/image'

interface Student {
  matricula: number
  nombre_abr?: string
  cve_nivel?: string
  cve_programa?: string
  cve_departamento?: string
  activo: boolean
}

interface ProcessFileResult {
  toInsert: Array<{ matricula: string | number; nombre_abr?: string; nombre?: string }>
  toUpdate: Array<{ matricula: number; updates: Record<string, unknown> }>
  toDeactivate: Array<{ matricula: number }>
  errors: string[]
}

const studentSchema = z.object({
  matricula: z.string().min(1, 'Student ID is required'),
  nombre_abr: z.string().optional(),
  cve_nivel: z.string().optional(),
  cve_programa: z.string().optional(),
  cve_departamento: z.string().optional(),
  activo: z.boolean().optional(),
})

type StudentForm = z.infer<typeof studentSchema>
type StudentRequest = Omit<StudentForm, 'matricula'> & {
  matricula: string | number
  activo?: boolean
}

export default function WhitelistPage() {
  const [students, setStudents] = useState<Student[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isUploading, setIsUploading] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [minMatricula, setMinMatricula] = useState<string>('')
  const [maxMatricula, setMaxMatricula] = useState<string>('')
  const [selectedStudents, setSelectedStudents] = useState<number[]>([])
  const [dryRunResult, setDryRunResult] = useState<ProcessFileResult | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [editingStudent, setEditingStudent] = useState<Student | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const router = useRouter()

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    setValue
  } = useForm<StudentForm>({
    resolver: zodResolver(studentSchema),
  })

  useEffect(() => {
    loadStudents()
  }, [])

  const loadStudents = async () => {
    setIsLoading(true)
    try {
      const response = await fetch('/api/students')
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to load students')
      }
      const result = await response.json()
      const loadedStudents = result.data || []
      setStudents(loadedStudents)
      console.log(`✅ Loaded ${loadedStudents.length} students`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load the student list')
      console.error('Error loading students:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleFileUpload = async (file: File) => {
    setIsUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await fetch('/api/students/upload', {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'File processing failed')
      }

      const result = await response.json()
      setDryRunResult(result)
      setIsDialogOpen(true)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to process the file')
    } finally {
      setIsUploading(false)
    }
  }

  const applyChanges = async () => {
    if (!dryRunResult) return

    try {
      const response = await fetch('/api/students/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(dryRunResult),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to apply changes')
      }

      const result = await response.json()
      toast.success(`Changes applied: ${result.inserted} inserted, ${result.updated} updated, ${result.deactivated} deactivated`)
      setIsDialogOpen(false)
      setDryRunResult(null)
      setSelectedFile(null)
      loadStudents()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to apply changes')
    }
  }

  const onSubmit = async (data: StudentForm) => {
    try {
      const url = editingStudent ? '/api/students' : '/api/students'
      const method = editingStudent ? 'PUT' : 'POST'
      
      const body: StudentRequest = editingStudent
        // Spread `matricula` last because disabled form data may include it; this avoids duplicate keys and preserves the existing ID.
        ? { ...data, matricula: editingStudent.matricula }
        : { ...data, activo: data.activo ?? true }
      
      if (body.activo !== undefined) {
        body.activo = Boolean(body.activo)
      }

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to save student')
      }

      toast.success(editingStudent ? 'Student updated successfully' : 'Student added successfully')
      setIsAddDialogOpen(false)
      setIsEditDialogOpen(false)
      setEditingStudent(null)
      reset()
      loadStudents()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to save student')
    }
  }

  const handleEdit = (student: Student) => {
    setEditingStudent(student)
    setValue('matricula', student.matricula.toString())
    setValue('nombre_abr', student.nombre_abr || '')
    setValue('cve_nivel', student.cve_nivel || '')
    setValue('cve_programa', student.cve_programa || '')
    setValue('cve_departamento', student.cve_departamento || '')
    setIsEditDialogOpen(true)
  }

  const handleToggleActive = async (student: Student) => {
    try {
      const response = await fetch('/api/students', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          matricula: student.matricula,
          activo: !student.activo
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to change status')
      }

      toast.success(`Student ${!student.activo ? 'activated' : 'deactivated'} successfully`)
      loadStudents()
    } catch (error) {
      toast.error('Failed to change student status')
    }
  }

  const handleDelete = async (student: Student) => {
    if (!confirm(`Are you sure you want to delete the student with ID ${student.matricula}?`)) {
      return
    }

    try {
      const response = await fetch(`/api/students?matricula=${student.matricula}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        throw new Error('Failed to delete student')
      }

      toast.success('Student deleted successfully')
      loadStudents()
    } catch (error) {
      toast.error('Failed to delete student')
    }
  }

  const handleExport = () => {
    try {
      const headers = ['Student ID', 'Name', 'Level', 'Program', 'Department', 'Active']
      const rows = students.map(s => [
        s.matricula,
        s.nombre_abr || '',
        s.cve_nivel || '',
        s.cve_programa || '',
        s.cve_departamento || '',
        s.activo ? 'Yes' : 'No'
      ])

      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
      ].join('\n')

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
      const link = document.createElement('a')
      const url = URL.createObjectURL(blob)
      link.setAttribute('href', url)
      link.setAttribute('download', `students_${new Date().toISOString().split('T')[0]}.csv`)
      link.style.visibility = 'hidden'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      toast.success('File exported successfully')
    } catch (error) {
      toast.error('Failed to export file')
    }
  }

  const filteredStudents = students.filter(student => {
    const matchesSearch = searchTerm === '' || 
      student.matricula.toString().includes(searchTerm) ||
      student.nombre_abr?.toLowerCase().includes(searchTerm.toLowerCase())
    
    const matchesMinMatricula = minMatricula === '' || 
      (minMatricula !== '' && !isNaN(parseInt(minMatricula)) && student.matricula >= parseInt(minMatricula))
    
    const matchesMaxMatricula = maxMatricula === '' || 
      (maxMatricula !== '' && !isNaN(parseInt(maxMatricula)) && student.matricula <= parseInt(maxMatricula))
    
    return matchesSearch && matchesMinMatricula && matchesMaxMatricula
  })

  const handleToggleStudent = (matricula: number) => {
    setSelectedStudents(prev => 
      prev.includes(matricula)
        ? prev.filter(m => m !== matricula)
        : [...prev, matricula]
    )
  }

  const handleSelectAll = () => {
    if (selectedStudents.length === filteredStudents.length) {
      setSelectedStudents([])
    } else {
      setSelectedStudents(filteredStudents.map(s => s.matricula))
    }
  }

  const handleToggleAllSelected = async (activo: boolean) => {
    if (selectedStudents.length === 0) {
      toast.error('No students selected')
      return
    }

    try {
      const { toggleStudentActive } = await import('@/lib/students')
      let successCount = 0
      let errorCount = 0

      for (const matricula of selectedStudents) {
        try {
          await toggleStudentActive(matricula, activo)
          successCount++
        } catch (error) {
          console.error(`Error updating student ${matricula}:`, error)
          errorCount++
        }
      }

      if (successCount > 0) {
        toast.success(`${successCount} student(s) ${activo ? 'activated' : 'deactivated'} successfully`)
      }
      if (errorCount > 0) {
        toast.error(`Failed to update ${errorCount} student(s)`)
      }

      setSelectedStudents([])
      loadStudents()
    } catch (error) {
      toast.error('Failed to update students')
    }
  }

  const handleDeleteSelected = async () => {
    if (selectedStudents.length === 0) {
      toast.error('No students selected')
      return
    }

    if (!confirm(`Are you sure you want to delete ${selectedStudents.length} student(s)? This action cannot be undone.`)) {
      return
    }

    try {
      let successCount = 0
      let errorCount = 0

      for (const matricula of selectedStudents) {
        try {
          const response = await fetch(`/api/students?matricula=${matricula}`, {
            method: 'DELETE',
          })

          if (!response.ok) {
            throw new Error('Failed to delete student')
          }

          successCount++
        } catch (error) {
          console.error(`Error deleting student ${matricula}:`, error)
          errorCount++
        }
      }

      if (successCount > 0) {
        toast.success(`${successCount} student(s) deleted successfully`)
      }
      if (errorCount > 0) {
        toast.error(`Failed to delete ${errorCount} student(s)`)
      }

      setSelectedStudents([])
      loadStudents()
    } catch (error) {
      toast.error('Failed to delete students')
    }
  }

  const activeStudents = filteredStudents.filter(s => s.activo)
  const inactiveStudents = filteredStudents.filter(s => !s.activo)

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#FFCD00] mx-auto"></div>
          <p className="mt-2 text-gray-600">Loading student list...</p>
        </div>
      </div>
    )
  }

  return (
    <AdminAuthGuard>
      <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center h-20">
            <div className="flex items-center space-x-4">
              <Button 
                variant="ghost" 
                onClick={() => router.push('/admin-dashboard')}
                className="mr-4 text-black hover:bg-gray-100"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
              <div className="relative w-16 h-16">
                <Image
                  src="/cetys-logo.jpg"
                  alt="CETYS Universidad"
                  fill
                  sizes="64px"
                  className="object-contain"
                />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-black">
                  Student Management
                </h1>
                <p className="text-sm text-gray-600">
                  Manage the authorized student list
                </p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card className="border-gray-200 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">
                Total Students
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-black">{students.length}</div>
              <p className="text-xs text-gray-500">
                In the database
              </p>
            </CardContent>
          </Card>

          <Card className="border-gray-200 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">
                Active
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-[#22C55E]">{activeStudents.length}</div>
              <p className="text-xs text-gray-500">
                Can reserve
              </p>
            </CardContent>
          </Card>

          <Card className="border-gray-200 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">
                Inactive
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-[#EF4444]">{inactiveStudents.length}</div>
              <p className="text-xs text-gray-500">
                Blocked
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-4 mb-8">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search by student ID or name..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
            <div className="w-full sm:w-48">
              <Input
                type="number"
                placeholder="Minimum student ID"
                value={minMatricula}
                onChange={(e) => setMinMatricula(e.target.value)}
              />
            </div>
            <div className="w-full sm:w-48">
              <Input
                type="number"
                placeholder="Maximum student ID"
                value={maxMatricula}
                onChange={(e) => setMaxMatricula(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            {selectedStudents.length > 0 && (
              <>
                <Button
                  variant="outline"
                  onClick={() => handleToggleAllSelected(true)}
                  className="border-green-500 text-green-500 hover:bg-green-500 hover:text-white"
                >
                  Activate ({selectedStudents.length})
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleToggleAllSelected(false)}
                  className="border-red-500 text-red-500 hover:bg-red-500 hover:text-white"
                >
                  Deactivate ({selectedStudents.length})
                </Button>
                <Button
                  variant="outline"
                  onClick={handleDeleteSelected}
                  className="border-red-600 text-red-600 hover:bg-red-600 hover:text-white"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete ({selectedStudents.length})
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setSelectedStudents([])}
                  className="border-gray-500 text-gray-500 hover:bg-gray-500 hover:text-white"
                >
                  Clear selection
                </Button>
              </>
            )}
            <div className="flex gap-2 ml-auto">
              <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger asChild>
                <Button className="bg-[#FFCD00] hover:bg-[#E6B800] text-black">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Student
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Add Student</DialogTitle>
                  <DialogDescription>
                    Add a new student to the database
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="matricula">Student ID *</Label>
                    <Input
                      id="matricula"
                      placeholder="Ej: 13664"
                      {...register('matricula')}
                    />
                    {errors.matricula && (
                      <p className="text-sm text-red-600">{errors.matricula.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="nombre_abr">Name</Label>
                    <Input
                      id="nombre_abr"
                      placeholder="E.g., PÉREZ GARCÍA, JUAN"
                      {...register('nombre_abr')}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="cve_nivel">Level</Label>
                      <Input
                        id="cve_nivel"
                        placeholder="Ej: PROF"
                        {...register('cve_nivel')}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="cve_programa">Program</Label>
                      <Input
                        id="cve_programa"
                        placeholder="Ej: LAE"
                        {...register('cve_programa')}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="cve_departamento">Department</Label>
                    <Input
                      id="cve_departamento"
                      placeholder="Ej: ECA"
                      {...register('cve_departamento')}
                    />
                  </div>

                  <div className="flex justify-end space-x-2 pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setIsAddDialogOpen(false)
                        reset()
                      }}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" className="bg-[#FFCD00] hover:bg-[#E6B800] text-black">
                      Add
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Upload className="h-4 w-4 mr-2" />
                  Upload Excel
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Upload Student List</DialogTitle>
                  <DialogDescription>
                    Select an Excel (.xlsx, .xls) or CSV (.csv) file with student records.
                    The file must have a &quot;matricula&quot; or &quot;matrícula&quot; column.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="file">File</Label>
                    <Input
                      id="file"
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) {
                          setSelectedFile(file)
                        }
                      }}
                    />
                    <p className="text-xs text-gray-500">
                      Supported formats: Excel (.xlsx, .xls) or CSV (.csv)
                    </p>
                  </div>
                  <div className="flex justify-end space-x-2">
                    <Button variant="outline" onClick={() => setSelectedFile(null)}>
                      Cancel
                    </Button>
                    <Button 
                      onClick={() => selectedFile && handleFileUpload(selectedFile)}
                      disabled={!selectedFile || isUploading}
                      className="bg-[#FFCD00] hover:bg-[#E6B800] text-black"
                    >
                      {isUploading ? 'Processing...' : 'Process'}
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>

              <Button variant="outline" onClick={handleExport}>
                <Download className="h-4 w-4 mr-2" />
                Export CSV
              </Button>
            </div>
          </div>
        </div>

        {dryRunResult && (
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Change Preview</DialogTitle>
                <DialogDescription>
                  Review changes before applying them to the database
                </DialogDescription>
              </DialogHeader>
              
              <div className="space-y-6">
                <div className="grid grid-cols-3 gap-4">
                  <Card>
                    <CardContent className="pt-4">
                      <div className="text-2xl font-bold text-green-600">
                        {dryRunResult.toInsert.length}
                      </div>
                      <p className="text-sm text-gray-600">New students</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <div className="text-2xl font-bold text-blue-600">
                        {dryRunResult.toUpdate.length}
                      </div>
                      <p className="text-sm text-gray-600">Updates</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <div className="text-2xl font-bold text-orange-600">
                        {dryRunResult.toDeactivate.length}
                      </div>
                      <p className="text-sm text-gray-600">Deactivations</p>
                    </CardContent>
                  </Card>
                </div>

                {dryRunResult.toInsert.length > 0 && (
                  <div>
                    <h4 className="font-medium mb-2">New Students ({dryRunResult.toInsert.length})</h4>
                    <div className="max-h-32 overflow-y-auto border rounded p-2">
                      {dryRunResult.toInsert.slice(0, 10).map((item, index) => (
                        <div key={index} className="text-sm text-gray-600 py-1">
                          Student ID: {item.matricula} - {item.nombre_abr || item.nombre || 'No name'}
                        </div>
                      ))}
                      {dryRunResult.toInsert.length > 10 && (
                        <div className="text-sm text-gray-500 italic">
                          ... and {dryRunResult.toInsert.length - 10} more
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {dryRunResult.toUpdate.length > 0 && (
                  <div>
                    <h4 className="font-medium mb-2">Updates ({dryRunResult.toUpdate.length})</h4>
                    <div className="max-h-32 overflow-y-auto border rounded p-2">
                      {dryRunResult.toUpdate.slice(0, 10).map((item, index) => (
                        <div key={index} className="text-sm text-gray-600 py-1">
                          Student ID: {item.matricula}
                        </div>
                      ))}
                      {dryRunResult.toUpdate.length > 10 && (
                        <div className="text-sm text-gray-500 italic">
                          ... and {dryRunResult.toUpdate.length - 10} more
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {dryRunResult.toDeactivate.length > 0 && (
                  <div>
                    <h4 className="font-medium mb-2 text-orange-600">Deactivations ({dryRunResult.toDeactivate.length})</h4>
                    <div className="max-h-32 overflow-y-auto border rounded p-2">
                      {dryRunResult.toDeactivate.slice(0, 10).map((item, index) => (
                        <div key={index} className="text-sm text-gray-600 py-1">
                          Student ID: {item.matricula}
                        </div>
                      ))}
                      {dryRunResult.toDeactivate.length > 10 && (
                        <div className="text-sm text-gray-500 italic">
                          ... and {dryRunResult.toDeactivate.length - 10} more
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {dryRunResult.errors.length > 0 && (
                  <div>
                    <h4 className="font-medium mb-2 text-red-600">Errors ({dryRunResult.errors.length})</h4>
                    <div className="max-h-32 overflow-y-auto border border-red-200 rounded p-2 bg-red-50">
                      {dryRunResult.errors.map((error, index) => (
                        <div key={index} className="text-sm text-red-600 py-1">
                          {error}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end space-x-2">
                  <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button 
                    onClick={applyChanges}
                    className="bg-[#FFCD00] hover:bg-[#E6B800] text-black"
                  >
                    Apply Changes
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}

        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Edit Student</DialogTitle>
              <DialogDescription>
                Update student details
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit_matricula">Student ID *</Label>
                <Input
                  id="edit_matricula"
                  placeholder="Ej: 13664"
                  {...register('matricula')}
                  disabled
                />
                <p className="text-xs text-gray-500">The student ID cannot be changed</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit_nombre_abr">Name</Label>
                <Input
                  id="edit_nombre_abr"
                  placeholder="E.g., PÉREZ GARCÍA, JUAN"
                  {...register('nombre_abr')}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit_cve_nivel">Level</Label>
                  <Input
                    id="edit_cve_nivel"
                    placeholder="Ej: PROF"
                    {...register('cve_nivel')}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit_cve_programa">Program</Label>
                  <Input
                    id="edit_cve_programa"
                    placeholder="Ej: LAE"
                    {...register('cve_programa')}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit_cve_departamento">Department</Label>
                <Input
                  id="edit_cve_departamento"
                  placeholder="Ej: ECA"
                  {...register('cve_departamento')}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit_activo">Status</Label>
                <Select
                  defaultValue={editingStudent?.activo ? 'true' : 'false'}
                  onValueChange={(value) => setValue('activo', value === 'true')}
                >
                  <SelectTrigger id="edit_activo">
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">Active</SelectItem>
                    <SelectItem value="false">Inactive</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-gray-500">
                  Inactive students cannot reserve study rooms
                </p>
              </div>

              <div className="flex justify-end space-x-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsEditDialogOpen(false)
                    setEditingStudent(null)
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

        <Card className="border-gray-200 shadow-sm">
          <CardHeader>
            <CardTitle className="text-black">Student List</CardTitle>
            <CardDescription>
              Manage students authorized to reserve study rooms
            </CardDescription>
          </CardHeader>
          <CardContent>
            {filteredStudents.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  No students found
                </h3>
                <p className="text-gray-600">
                  {searchTerm ? 'Try different search terms' : 'Add students or upload a file to get started'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">
                        <input
                          type="checkbox"
                          checked={selectedStudents.length === filteredStudents.length && filteredStudents.length > 0}
                          onChange={handleSelectAll}
                          className="w-4 h-4 text-[#22C55E] bg-gray-100 border-gray-300 rounded focus:ring-[#22C55E] focus:ring-2 cursor-pointer"
                        />
                      </TableHead>
                      <TableHead>Student ID</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Level</TableHead>
                      <TableHead>Program</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredStudents.map((student) => (
                      <TableRow key={student.matricula}>
                        <TableCell>
                          <input
                            type="checkbox"
                            checked={selectedStudents.includes(student.matricula)}
                            onChange={() => handleToggleStudent(student.matricula)}
                            className="w-4 h-4 text-[#22C55E] bg-gray-100 border-gray-300 rounded focus:ring-[#22C55E] focus:ring-2 cursor-pointer"
                          />
                        </TableCell>
                        <TableCell className="font-medium">
                          {student.matricula}
                        </TableCell>
                        <TableCell>
                          {student.nombre_abr || 'No name'}
                        </TableCell>
                        <TableCell>
                          {student.cve_nivel || '-'}
                        </TableCell>
                        <TableCell>
                          {student.cve_programa || '-'}
                        </TableCell>
                        <TableCell>
                          {student.cve_departamento || '-'}
                        </TableCell>
                        <TableCell>
                          <Badge 
                            variant="secondary" 
                            className={
                              student.activo 
                                ? 'bg-[#DCFCE7] text-[#16A34A]' 
                                : 'bg-[#FEE2E2] text-[#DC2626]'
                            }
                          >
                            {student.activo ? 'Active' : 'Inactive'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex space-x-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleEdit(student)}
                              className="h-8 w-8 p-0"
                            >
                              <Edit className="h-4 w-4 text-blue-600" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleToggleActive(student)}
                              className={`h-8 w-8 p-0 ${student.activo ? 'text-orange-600' : 'text-green-600'}`}
                            >
                              {student.activo ? '🚫' : '✅'}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDelete(student)}
                              className="h-8 w-8 p-0"
                            >
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
    </AdminAuthGuard>
  )
}
