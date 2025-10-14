import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'

// Must be set via SESSION_SECRET in production
const SESSION_SECRET = process.env.SESSION_SECRET || 'default-secret-change-in-production'
const SESSION_DURATION = 60 * 60 * 24 // 24 hours

function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex')
}

function hashSession(sessionToken: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(sessionToken)
    .digest('hex')
}

export async function verifyAdminSession(): Promise<boolean> {
  try {
    const cookieStore = await cookies()
    const sessionToken = cookieStore.get('admin-session-token')?.value
    const sessionHash = cookieStore.get('admin-session-hash')?.value

    if (!sessionToken || !sessionHash) {
      return false
    }

    const expectedHash = hashSession(sessionToken)
    if (sessionHash !== expectedHash) {
      return false
    }

    // Expiry relies on cookie maxAge; tokens are not timestamped separately
    return true
  } catch (error) {
    console.error('Error verifying admin session:', error)
    return false
  }
}

export async function createAdminSession(): Promise<{ token: string; hash: string }> {
  const token = generateSessionToken()
  const hash = hashSession(token)

  const cookieStore = await cookies()

  cookieStore.set('admin-session-token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: SESSION_DURATION,
    path: '/',
  })

  cookieStore.set('admin-session-hash', hash, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: SESSION_DURATION,
    path: '/',
  })

  return { token, hash }
}

export async function destroyAdminSession(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.delete('admin-session-token')
  cookieStore.delete('admin-session-hash')
  cookieStore.delete('admin-session')
}

export async function requireAdminAuth(
  _request?: NextRequest
): Promise<NextResponse | null> {
  void _request
  const isAuthenticated = await verifyAdminSession()

  if (!isAuthenticated) {
    return NextResponse.json(
      { error: 'Unauthorized. Admin authentication required.' },
      { status: 401 }
    )
  }

  return null
}

export async function checkAdminAuth(): Promise<boolean> {
  try {
    const response = await fetch('/api/admin/verify', {
      method: 'GET',
      credentials: 'include',
    })

    if (!response.ok) {
      return false
    }

    const data = await response.json()
    return data.authenticated === true
  } catch (error) {
    console.error('Error checking admin auth:', error)
    return false
  }
}
