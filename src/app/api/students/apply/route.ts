import { NextRequest, NextResponse } from 'next/server'
import { applyStudentChanges, ProcessFileResult } from '@/lib/students'
import { requireAdminAuth } from '@/lib/auth-admin'

export async function POST(request: NextRequest) {
  try {
    const authError = await requireAdminAuth(request)
    if (authError) {
      return authError
    }
    const body = await request.json()
    const result: ProcessFileResult = body

    if (!result || !result.toInsert || !result.toUpdate || !result.toDeactivate) {
      return NextResponse.json(
        { error: 'Invalid data' },
        { status: 400 }
      )
    }

    const response = await applyStudentChanges(result)

    return NextResponse.json({
      success: true,
      ...response
    })

  } catch (error) {
    console.error('Error applying changes:', error)
    return NextResponse.json(
      { 
        error: 'Error applying changes',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

