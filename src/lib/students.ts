import { supabase } from './supabase'

export interface Student {
  matricula: number
  nombre_abr?: string
  cve_nivel?: string
  cve_programa?: string
  cve_departamento?: string
  activo: boolean
}

export interface StudentRow {
  matricula: string | number
  nombre_abr?: string
  nombre?: string
  cve_nivel?: string
  cve_programa?: string
  cve_departamento?: string
  activo?: boolean
}

export function normalizeMatricula(matricula: string | number): number {
  const str = String(matricula).trim()
  return parseInt(str.replace(/^0+/, '') || '0', 10)
}

export async function getAllStudents(): Promise<Student[]> {
  let allStudents: Student[] = []
  let from = 0
  // Supabase defaults to a max of 1000 rows per request
  const pageSize = 1000

  while (true) {
    const { data, error, count } = await supabase
      .from('students')
      .select('*', { count: 'exact' })
      .order('matricula', { ascending: true })
      .range(from, from + pageSize - 1)

    if (error) {
      console.error('Error fetching students:', error)
      throw new Error(`Error fetching students: ${error.message}`)
    }

    if (data) {
      allStudents = [...allStudents, ...data]
    }

    if (!data || data.length < pageSize || (count && allStudents.length >= count)) {
      break
    }

    from += pageSize
  }

  return allStudents
}

export async function getStudentByMatricula(matricula: string | number): Promise<Student | null> {
  const normalizedMatricula = normalizeMatricula(matricula)

  const { data, error } = await supabase
    .from('students')
    .select('*')
    .eq('matricula', normalizedMatricula)
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      return null
    }
    console.error('Error fetching student:', error)
    throw new Error(`Error fetching student: ${error.message}`)
  }

  return data
}

export async function createStudent(student: StudentRow): Promise<Student> {
  const normalizedMatricula = normalizeMatricula(student.matricula)

  const { data, error } = await supabase
    .from('students')
    .insert({
      matricula: normalizedMatricula,
      nombre_abr: student.nombre_abr || student.nombre || null,
      cve_nivel: student.cve_nivel || null,
      cve_programa: student.cve_programa || null,
      cve_departamento: student.cve_departamento || null,
      activo: true,
    })
    .select()
    .single()

  if (error) {
    console.error('Error creating student:', error)
    throw new Error(`Error creating student: ${error.message}`)
  }

  return data
}

export async function updateStudent(
  matricula: string | number,
  updates: Partial<Omit<Student, 'matricula'>>
): Promise<Student> {
  const normalizedMatricula = normalizeMatricula(matricula)

  const { data, error } = await supabase
    .from('students')
    .update(updates)
    .eq('matricula', normalizedMatricula)
    .select()
    .single()

  if (error) {
    console.error('Error updating student:', error)
    throw new Error(`Error updating student: ${error.message}`)
  }

  return data
}

export async function toggleStudentActive(matricula: string | number, activo: boolean): Promise<Student> {
  return updateStudent(matricula, { activo })
}

export async function deleteStudent(matricula: string | number): Promise<void> {
  const normalizedMatricula = normalizeMatricula(matricula)

  const { error } = await supabase
    .from('students')
    .delete()
    .eq('matricula', normalizedMatricula)

  if (error) {
    console.error('Error deleting student:', error)
    throw new Error(`Error deleting student: ${error.message}`)
  }
}

export interface ProcessFileResult {
  toInsert: StudentRow[]
  toUpdate: Array<{ matricula: number; updates: Partial<Student> }>
  toDeactivate: Array<{ matricula: number }>
  errors: string[]
}

export async function processStudentFile(rows: StudentRow[]): Promise<ProcessFileResult> {
  const result: ProcessFileResult = {
    toInsert: [],
    toUpdate: [],
    toDeactivate: [],
    errors: [],
  }

  try {
    const existingStudents = await getAllStudents()
    const existingMap = new Map<number, Student>()

    existingStudents.forEach(student => {
      existingMap.set(student.matricula, student)
    })

    const fileMatriculas = new Set<number>()
    const processedMatriculas = new Set<number>()

    for (const row of rows) {
      try {
        const normalizedMatricula = normalizeMatricula(row.matricula)

        if (isNaN(normalizedMatricula) || normalizedMatricula <= 0) {
          result.errors.push(`Invalid student ID: ${row.matricula}`)
          continue
        }

        if (processedMatriculas.has(normalizedMatricula)) {
          result.errors.push(`Duplicate student ID in file: ${normalizedMatricula}`)
          continue
        }
        processedMatriculas.add(normalizedMatricula)
        fileMatriculas.add(normalizedMatricula)

        const existing = existingMap.get(normalizedMatricula)
        const nombre = row.nombre_abr || row.nombre

        if (existing) {
          const activo = row.activo !== undefined ? row.activo : existing.activo

          const hasChanges =
            (nombre && existing.nombre_abr !== nombre) ||
            (row.cve_nivel && existing.cve_nivel !== row.cve_nivel) ||
            (row.cve_programa && existing.cve_programa !== row.cve_programa) ||
            (row.cve_departamento && existing.cve_departamento !== row.cve_departamento) ||
            (row.activo !== undefined && existing.activo !== row.activo)

          if (hasChanges) {
            result.toUpdate.push({
              matricula: normalizedMatricula,
              updates: {
                nombre_abr: nombre || existing.nombre_abr,
                cve_nivel: row.cve_nivel || existing.cve_nivel,
                cve_programa: row.cve_programa || existing.cve_programa,
                cve_departamento: row.cve_departamento || existing.cve_departamento,
                activo,
              },
            })
          }
        } else {
          const activo = row.activo !== undefined ? row.activo : true

          result.toInsert.push({
            matricula: normalizedMatricula,
            nombre_abr: nombre,
            nombre,
            cve_nivel: row.cve_nivel,
            cve_programa: row.cve_programa,
            cve_departamento: row.cve_departamento,
            activo,
          })
        }
      } catch (error) {
        result.errors.push(
          `Error processing row with student ID ${row.matricula}: ${error instanceof Error ? error.message : 'Unknown error'}`
        )
      }
    }

    existingStudents.forEach(student => {
      if (!fileMatriculas.has(student.matricula) && student.activo) {
        result.toDeactivate.push({ matricula: student.matricula })
      }
    })
  } catch (error) {
    result.errors.push(`General error: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }

  return result
}

export async function applyStudentChanges(result: ProcessFileResult): Promise<{
  inserted: number
  updated: number
  deactivated: number
  errors: string[]
}> {
  const response = {
    inserted: 0,
    updated: 0,
    deactivated: 0,
    errors: [] as string[],
  }

  try {
    if (result.toInsert.length > 0) {
      const studentsToInsert = result.toInsert.map(row => ({
        matricula: normalizeMatricula(row.matricula),
        nombre_abr: row.nombre_abr || row.nombre || null,
        cve_nivel: row.cve_nivel || null,
        cve_programa: row.cve_programa || null,
        cve_departamento: row.cve_departamento || null,
        activo: row.activo !== undefined ? row.activo : true,
      }))

      const { error: insertError } = await supabase
        .from('students')
        .insert(studentsToInsert)

      if (insertError) {
        response.errors.push(`Error inserting students: ${insertError.message}`)
      } else {
        response.inserted = result.toInsert.length
      }
    }

    for (const update of result.toUpdate) {
      try {
        await updateStudent(update.matricula, update.updates)
        response.updated++
      } catch (error) {
        response.errors.push(
          `Error updating student ID ${update.matricula}: ${error instanceof Error ? error.message : 'Unknown error'}`
        )
      }
    }

    for (const deactivate of result.toDeactivate) {
      try {
        await toggleStudentActive(deactivate.matricula, false)
        response.deactivated++
      } catch (error) {
        response.errors.push(
          `Error deactivating student ID ${deactivate.matricula}: ${error instanceof Error ? error.message : 'Unknown error'}`
        )
      }
    }
  } catch (error) {
    response.errors.push(
      `General error applying changes: ${error instanceof Error ? error.message : 'Unknown error'}`
    )
  }

  return response
}
