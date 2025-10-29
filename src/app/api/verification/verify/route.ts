import { NextRequest, NextResponse } from 'next/server'
import { validateVerificationCode } from '@/lib/verification'

export async function POST(request: NextRequest) {
  try {
    const { matricula, code } = await request.json()
    
    if (!matricula || typeof matricula !== 'string') {
      return NextResponse.json(
        { error: 'Student ID is required' },
        { status: 400 }
      )
    }
    
    if (!code || typeof code !== 'string') {
      return NextResponse.json(
        { error: 'Verification code is required' },
        { status: 400 }
      )
    }
    
    const result = validateVerificationCode(matricula, code)
    
    if (!result.valid) {
      return NextResponse.json(
        { error: result.message || 'Invalid verification code' },
        { status: 400 }
      )
    }
    
    return NextResponse.json({
      success: true,
      message: 'Verification code is valid'
    })
  } catch (error) {
    console.error('Verification error:', error)
    return NextResponse.json(
      { error: 'Error processing request' },
      { status: 500 }
    )
  }
}

