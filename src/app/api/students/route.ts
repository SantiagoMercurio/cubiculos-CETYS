import { NextRequest, NextResponse } from 'next/server'
import { getAllStudents, createStudent, updateStudent, toggleStudentActive, deleteStudent, StudentRow } from '@/lib/students'
import { requireAdminAuth } from '@/lib/auth-admin'

export async function GET(request: NextRequest) {
  try {
    const authError = await requireAdminAuth(request)
    if (authError) {
      return authError
    }

    const students = await getAllStudents()
    return NextResponse.json({
      success: true,
      data: students
    })
  } catch (error) {
    console.error('Error fetching students:', error)
    return NextResponse.json(
      { 
        error: 'Error fetching students',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const authError = await requireAdminAuth(request)
    if (authError) {
      return authError
    }

    const body = await request.json()
    const student: StudentRow = body

    if (!student.matricula) {
      return NextResponse.json(
        { error: 'Student ID is required' },
        { status: 400 }
      )
    }

    const newStudent = await createStudent(student)

    return NextResponse.json({
      success: true,
      data: newStudent
    })
  } catch (error) {
    console.error('Error creating student:', error)
    return NextResponse.json(
      { 
        error: 'Error creating student',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    const authError = await requireAdminAuth(request)
    if (authError) {
      return authError
    }

    const body = await request.json()
    const { matricula, ...updates } = body

    if (!matricula) {
      return NextResponse.json(
        { error: 'Student ID is required' },
        { status: 400 }
      )
    }

    const updatedStudent = await updateStudent(matricula, updates)

    return NextResponse.json({
      success: true,
      data: updatedStudent
    })
  } catch (error) {
    console.error('Error updating student:', error)
    return NextResponse.json(
      { 
        error: 'Error updating student',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authError = await requireAdminAuth(request)
    if (authError) {
      return authError
    }

    const { searchParams } = new URL(request.url)
    const matricula = searchParams.get('matricula')

    if (!matricula) {
      return NextResponse.json(
        { error: 'Student ID is required' },
        { status: 400 }
      )
    }

    await deleteStudent(matricula)

    return NextResponse.json({
      success: true,
      message: 'Student deleted successfully'
    })
  } catch (error) {
    console.error('Error deleting student:', error)
    return NextResponse.json(
      { 
        error: 'Error deleting student',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const authError = await requireAdminAuth(request)
    if (authError) {
      return authError
    }

    const body = await request.json()
    const { matricula, activo } = body

    if (!matricula || typeof activo !== 'boolean') {
      return NextResponse.json(
        { error: 'Student ID and active status are required' },
        { status: 400 }
      )
    }

    const updatedStudent = await toggleStudentActive(matricula, activo)

    return NextResponse.json({
      success: true,
      data: updatedStudent
    })
  } catch (error) {
    console.error('Error changing student status:', error)
    return NextResponse.json(
      { 
        error: 'Error changing student status',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

