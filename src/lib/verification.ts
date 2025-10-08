export interface VerificationCode {
  code: string
  matricula: string
  email: string
  expiresAt: number
  attempts: number
}

// In-memory store — use Redis or DB in production / multi-instance deploys
const verificationCodes = new Map<string, VerificationCode>()

export function generateVerificationCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString()
}

export function createVerificationCode(matricula: string): { code: string; email: string } {
  cleanupExpiredCodes()

  const code = generateVerificationCode()
  const email = `e0${matricula}@cetys.edu.mx`

  // Codes expire after 10 minutes
  const expiresAt = Date.now() + 10 * 60 * 1000
  verificationCodes.set(matricula, {
    code,
    matricula,
    email,
    expiresAt,
    attempts: 0,
  })

  return { code, email }
}

export function validateVerificationCode(
  matricula: string,
  code: string
): { valid: boolean; message?: string } {
  cleanupExpiredCodes()

  const verification = verificationCodes.get(matricula)

  if (!verification) {
    return { valid: false, message: 'No verification code found. Please request a new one.' }
  }

  if (Date.now() > verification.expiresAt) {
    verificationCodes.delete(matricula)
    return { valid: false, message: 'The verification code has expired. Please request a new one.' }
  }

  // Max 5 failed attempts per code
  if (verification.attempts >= 5) {
    verificationCodes.delete(matricula)
    return { valid: false, message: 'Too many failed attempts. Please request a new code.' }
  }

  if (verification.code !== code) {
    verification.attempts++
    return { valid: false, message: 'Incorrect verification code. Please try again.' }
  }

  verificationCodes.delete(matricula)
  return { valid: true }
}

export function getVerificationCode(matricula: string): VerificationCode | null {
  cleanupExpiredCodes()
  return verificationCodes.get(matricula) || null
}

function cleanupExpiredCodes(): void {
  const now = Date.now()
  for (const [key, verification] of verificationCodes.entries()) {
    if (now > verification.expiresAt) {
      verificationCodes.delete(key)
    }
  }
}

export function clearVerificationCode(matricula: string): void {
  verificationCodes.delete(matricula)
}
