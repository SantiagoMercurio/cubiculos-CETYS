import { NextRequest, NextResponse } from 'next/server'
import nodemailer from 'nodemailer'

function createGmailTransporter() {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    return null
  }
  
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  })
}

function getVerificationEmailTemplate(code: string, matricula: string) {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verification Code</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f5f5f5;">
  <table role="presentation" style="width: 100%; border-collapse: collapse; background-color: #f5f5f5;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="max-width: 600px; width: 100%; border-collapse: collapse; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
          <tr>
            <td style="padding: 40px 40px 20px; text-align: center; background: linear-gradient(135deg, #FFCD00 0%, #E6B800 100%); border-radius: 8px 8px 0 0;">
              <h1 style="margin: 0; color: #000000; font-size: 28px; font-weight: bold;">
                CETYS Universidad
              </h1>
              <p style="margin: 8px 0 0; color: #000000; font-size: 16px;">
                Study Room Reservation System
              </p>
            </td>
          </tr>
          
          <tr>
            <td style="padding: 40px;">
              <h2 style="margin: 0 0 20px; color: #1a1a1a; font-size: 24px; font-weight: 600;">
                Verification Code
              </h2>
              
              <p style="margin: 0 0 20px; color: #4a4a4a; font-size: 16px; line-height: 1.6;">
                Hello,
              </p>
              
              <p style="margin: 0 0 30px; color: #4a4a4a; font-size: 16px; line-height: 1.6;">
                You requested a verification code to make a study room reservation.
                Use the following code to complete your reservation:
              </p>
              
              <table role="presentation" style="width: 100%; border-collapse: collapse; margin: 0 0 30px;">
                <tr>
                  <td align="center" style="padding: 0;">
                    <div style="background-color: #f8f9fa; border: 2px dashed #FFCD00; border-radius: 8px; padding: 30px; text-align: center;">
                      <div style="font-size: 42px; font-weight: bold; letter-spacing: 8px; color: #1a1a1a; font-family: 'Courier New', monospace;">
                        ${code}
                      </div>
                    </div>
                  </td>
                </tr>
              </table>
              
              <p style="margin: 0 0 20px; color: #4a4a4a; font-size: 14px; line-height: 1.6;">
                <strong>⚠️ Important:</strong>
              </p>
              <ul style="margin: 0 0 30px; padding-left: 20px; color: #4a4a4a; font-size: 14px; line-height: 1.8;">
                <li>This code expires in <strong>10 minutes</strong></li>
                <li>Do not share this code with anyone</li>
                <li>If you did not request this code, please ignore this email</li>
              </ul>
              
              <p style="margin: 0; color: #6a6a6a; font-size: 12px; line-height: 1.6;">
                Student ID: <strong>${matricula}</strong>
              </p>
            </td>
          </tr>
          
          <tr>
            <td style="padding: 30px 40px; background-color: #f8f9fa; border-radius: 0 0 8px 8px; text-align: center;">
              <p style="margin: 0 0 10px; color: #6a6a6a; font-size: 12px;">
                CETYS University - Library
              </p>
              <p style="margin: 0; color: #9a9a9a; font-size: 11px;">
                This is an automated email. Please do not reply to this message.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `
}

export async function POST(request: NextRequest) {
  try {
    const { to, code, matricula } = await request.json()
    
    if (!to || !code) {
      return NextResponse.json(
        { error: 'Email and verification code are required' },
        { status: 400 }
      )
    }
    
    const gmailTransporter = createGmailTransporter()
    if (gmailTransporter) {
      try {
        const fromEmail = process.env.GMAIL_USER || 'noreply@localhost'
        const fromName = process.env.GMAIL_FROM_NAME || 'Reservation System'
        
        await gmailTransporter.sendMail({
          from: `"${fromName}" <${fromEmail}>`,
          to: to,
          subject: 'Verification Code - CETYS Study Room Reservation',
          html: getVerificationEmailTemplate(code, matricula),
        })
        
        console.log('Verification email sent successfully')
        
        return NextResponse.json({
          success: true,
          message: 'Email sent successfully'
        })
      } catch (gmailError) {
        console.error('Error sending email with Gmail SMTP:', gmailError)
        const message = gmailError instanceof Error ? gmailError.message : 'Unknown error'
        return NextResponse.json(
          { error: 'Error sending email: ' + message },
          { status: 500 }
        )
      }
    }
    
    // Gmail unset: return the code for development.
    console.log('[DEV MODE] Gmail SMTP is not configured')
    console.log('[DEV MODE] Verification code:', code)
    console.log('[DEV MODE] Set GMAIL_USER and GMAIL_APP_PASSWORD in .env.local')
    
    return NextResponse.json({
      success: true,
      message: 'Development mode: the code will be shown on screen',
      devCode: code,
      testing: true,
      suggestion: 'Set GMAIL_USER and GMAIL_APP_PASSWORD in .env.local to send real emails'
    })
  } catch (error) {
    console.error('Email route error:', error)
    return NextResponse.json(
      { error: 'Error processing email request' },
      { status: 500 }
    )
  }
}

