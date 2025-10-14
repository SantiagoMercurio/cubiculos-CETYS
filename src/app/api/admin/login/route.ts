import { NextRequest, NextResponse } from 'next/server'
import { AdminLoginSchema } from '@/lib/schemas'
import { createAdminSession } from '@/lib/auth-admin'

// In-memory rate limiting does not work across instances; use Redis in production.
const loginAttempts = new Map<string, { count: number; resetAt: number }>()
const MAX_ATTEMPTS = 5
const LOCKOUT_DURATION = 15 * 60 * 1000

function getClientId(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for')
  const ip = forwarded ? forwarded.split(',')[0] : request.headers.get('x-real-ip') || 'unknown'
  return ip
}

function checkRateLimit(clientId: string): boolean {
  const now = Date.now()
  const attempt = loginAttempts.get(clientId)

  if (!attempt) {
    return true
  }

  if (now > attempt.resetAt) {
    loginAttempts.delete(clientId)
    return true
  }

  if (attempt.count >= MAX_ATTEMPTS) {
    return false
  }

  return true
}

function recordFailedAttempt(clientId: string): void {
  const now = Date.now()
  const attempt = loginAttempts.get(clientId)

  if (!attempt || now > attempt.resetAt) {
    loginAttempts.set(clientId, {
      count: 1,
      resetAt: now + LOCKOUT_DURATION,
    })
  } else {
    attempt.count++
  }
}

export async function POST(request: NextRequest) {
  try {
    const clientId = getClientId(request)

    if (!checkRateLimit(clientId)) {
      return NextResponse.json(
        { 
          message: 'Too many failed attempts. Please try again in 15 minutes.'
        },
        { status: 429 }
      )
    }

    const body = await request.json()
    const validatedData = AdminLoginSchema.parse(body)

    const { username, password } = validatedData

    const adminUser = process.env.ADMIN_USER || 'admin'
    const adminPass = process.env.ADMIN_PASS || 'admin'

    if (username === adminUser && password === adminPass) {
      loginAttempts.delete(clientId)

      await createAdminSession()

      return NextResponse.json({
        success: true,
        message: 'Login successful',
      })
    } else {
      recordFailedAttempt(clientId)

      return NextResponse.json(
        { message: 'Invalid credentials' },
        { status: 401 }
      )
    }
  } catch (error) {
    console.error('Admin login error:', error)
    return NextResponse.json(
      { message: 'Request error' },
      { status: 400 }
    )
  }
}
