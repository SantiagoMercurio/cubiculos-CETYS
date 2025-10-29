import { NextRequest, NextResponse } from 'next/server'
import { createVerificationCode } from '@/lib/verification'

export async function POST(request: NextRequest) {
  try {
    const { matricula } = await request.json()
    
    if (!matricula || typeof matricula !== 'string') {
      return NextResponse.json(
        { error: 'Student ID is required' },
        { status: 400 }
      )
    }
    
    const { code, email } = createVerificationCode(matricula)
    
    try {
      const emailResponse = await fetch(`${request.nextUrl.origin}/api/verification/email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to: email,
          code,
          matricula
        })
      })
      
      const emailResult = await emailResponse.json()
      
      if (!emailResponse.ok) {
        console.error('Error sending email:', emailResult)
        
        if (emailResult.devCode || emailResult.testing) {
          return NextResponse.json({
            success: true,
            message: emailResult.message || 'Code generated (development mode)',
            code: emailResult.devCode || code,
            warning: emailResult.warning || 'The code will be shown on screen for testing'
          })
        }
        
        if (process.env.NODE_ENV === 'production') {
          return NextResponse.json(
            { error: emailResult.error || 'Error sending email. Please try again.' },
            { status: 500 }
          )
        }
        
        return NextResponse.json({
          success: true,
          message: 'Code generated (delivery error, development mode)',
          code: code,
          warning: 'Email delivery failed, but here is the code for testing'
        })
      }
      
      return NextResponse.json({
        success: true,
        message: emailResult.message || 'Verification code sent',
        ...(emailResult.devCode && { code: emailResult.devCode }),
        ...(emailResult.testing && { testing: true }),
        ...(emailResult.warning && { warning: emailResult.warning })
      })
    } catch (error) {
      console.error('Email delivery error:', error)
      
      if (process.env.NODE_ENV === 'development') {
        return NextResponse.json({
          success: true,
          message: 'Code generated (delivery error, development mode)',
          code: code,
          warning: 'Email delivery failed, but here is the code for testing'
        })
      }
      
      return NextResponse.json(
        { error: 'Error sending email. Please try again.' },
        { status: 500 }
      )
    }
  } catch (error) {
    console.error('Send verification error:', error)
    return NextResponse.json(
      { error: 'Error processing request' },
      { status: 500 }
    )
  }
}

