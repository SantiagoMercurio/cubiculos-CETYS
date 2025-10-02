import { supabase } from './supabase'
import { VerifyMatriculaSchema } from './schemas'

export interface User {
  id: string
  email: string
  matricula?: string
  verified: boolean
  role: 'student' | 'admin'
}

export async function getCurrentUser(): Promise<User | null> {
  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) {
    return null
  }

  const { data: userData, error: userError } = await supabase
    .from('users')
    .select('*')
    .eq('id', user.id)
    .single()

  if (userError || !userData) {
    return null
  }

  return userData as User
}

export async function verifyMatricula(matricula: string): Promise<{ valid: boolean; message?: string }> {
  try {
    const validatedData = VerifyMatriculaSchema.parse({ matricula })
    const trimmedMatricula = validatedData.matricula.trim()

    // students.matricula is int8 — strip leading zeros before lookup
    const normalizedNumber = parseInt(trimmedMatricula.replace(/^0+/, '') || '0', 10)

    // Lookup without activo filter so we can distinguish missing vs inactive
    const { data: studentEntry, error } = await supabase
      .from('students')
      .select('*')
      .eq('matricula', normalizedNumber)
      .single()

    if (error) {
      // PGRST116 = no rows
      if (error.code === 'PGRST116') {
        return { valid: false, message: 'Student ID not found in the authorized student list' }
      }

      console.error('Supabase error verifying student ID:', error)
      return { valid: false, message: `Connection error: ${error.message}` }
    }

    if (!studentEntry) {
      return { valid: false, message: 'Student ID not found in the authorized student list' }
    }

    if (!studentEntry.activo) {
      return {
        valid: false,
        message: 'Your student ID is inactive. Please contact administration to reactivate it.',
      }
    }

    return { valid: true }
  } catch (error) {
    console.error('Error verifying student ID:', error)
    if (error instanceof Error && error.name === 'ZodError') {
      return { valid: false, message: 'Invalid student ID format. It must be a number.' }
    }
    return { valid: false, message: 'Invalid student ID format' }
  }
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) {
    throw new Error(error.message)
  }
}

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    throw new Error(error.message)
  }

  return data
}

export async function signUpWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
  })

  if (error) {
    throw new Error(error.message)
  }

  if (data.user) {
    const { error: insertError } = await supabase
      .from('users')
      .insert({
        id: data.user.id,
        email: data.user.email!,
        verified: false,
        role: 'student',
      })

    if (insertError) {
      console.error('Error creating user record:', insertError)
    }
  }

  return data
}

export async function resetPassword(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  })

  if (error) {
    throw new Error(error.message)
  }
}

export async function getStudentName(matricula: string): Promise<string | null> {
  try {
    const trimmedMatricula = matricula.trim()
    const normalizedNumber = parseInt(trimmedMatricula.replace(/^0+/, '') || '0', 10)

    const { data: studentEntry, error } = await supabase
      .from('students')
      .select('nombre_abr')
      .eq('matricula', normalizedNumber)
      .single()

    if (error || !studentEntry) {
      return null
    }

    return studentEntry.nombre_abr || null
  } catch (error) {
    console.error('Error fetching student name:', error)
    return null
  }
}
