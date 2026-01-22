/**
 * Verify Supabase connection and students table.
 * Run: node scripts/verify-supabase.js
 */

import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

dotenv.config({ path: join(__dirname, '..', '.env.local') })
dotenv.config({ path: join(__dirname, '..', '.env') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

console.log('Checking Supabase configuration...\n')

if (!supabaseUrl || !supabaseKey) {
  console.error('ERROR: Missing environment variables')
  console.log('\nRequired:')
  console.log('  NEXT_PUBLIC_SUPABASE_URL=' + (supabaseUrl || 'MISSING'))
  console.log('  NEXT_PUBLIC_SUPABASE_ANON_KEY=' + (supabaseKey ? supabaseKey.substring(0, 20) + '...' : 'MISSING'))
  console.log('\nCreate a .env.local file with these values')
  process.exit(1)
}

console.log('Environment variables found')
console.log('URL:', supabaseUrl)
console.log('Key:', supabaseKey.substring(0, 30) + '...\n')

const supabase = createClient(supabaseUrl, supabaseKey)

async function verifyConnection() {
  console.log('Checking Supabase connection...')

  try {
    const { error } = await supabase
      .from('students')
      .select('count')
      .limit(1)

    if (error) {
      console.error('Connection error:', error.message)
      console.error('  Code:', error.code)
      console.error('  Details:', error.details)
      return false
    }

    console.log('Connected to Supabase\n')
    return true
  } catch (err) {
    console.error('Connection error:', err.message)
    return false
  }
}

async function verifyTableStructure() {
  console.log('Checking students table structure...')

  try {
    const { data, error } = await supabase
      .from('students')
      .select('*')
      .limit(1)

    if (error) {
      console.error('Cannot access table:', error.message)
      console.error('  Code:', error.code)
      console.error('  Details:', error.details)
      console.log('\nCheck that:')
      console.log('  1. The "students" table exists')
      console.log('  2. You have read permissions')
      console.log('  3. RLS policies allow the query')
      return false
    }

    console.log('Table is accessible')

    if (data && data.length > 0) {
      const firstRow = data[0]
      const requiredColumns = ['matricula', 'activo']
      const missingColumns = requiredColumns.filter(col => !(col in firstRow))

      if (missingColumns.length > 0) {
        console.error('Missing columns:', missingColumns.join(', '))
        return false
      }

      console.log('Required columns present:', requiredColumns.join(', '))
      console.log('Available columns:', Object.keys(firstRow).join(', '))
      console.log('matricula type:', typeof firstRow.matricula, '(should be number)')
    }

    return true
  } catch (err) {
    console.error('Error:', err.message)
    return false
  }
}

async function verifyData() {
  console.log('\nChecking table data...')

  try {
    const { count: totalCount, error: countError } = await supabase
      .from('students')
      .select('*', { count: 'exact', head: true })

    if (countError) {
      console.error('Error counting rows:', countError.message)
      return false
    }

    console.log(`Total rows: ${totalCount || 0}`)

    const { count: activeCount, error: activeError } = await supabase
      .from('students')
      .select('*', { count: 'exact', head: true })
      .eq('activo', true)

    if (activeError) {
      console.error('Error counting active rows:', activeError.message)
      return false
    }

    console.log(`Active rows: ${activeCount || 0}`)

    const { data: sampleData, error: sampleError } = await supabase
      .from('students')
      .select('matricula, activo, nombre_abr')
      .eq('activo', true)
      .limit(5)

    if (sampleError) {
      console.error('Error fetching samples:', sampleError.message)
      return false
    }

    if (sampleData && sampleData.length > 0) {
      console.log('\nSample active student IDs:')
      sampleData.forEach((row, index) => {
        console.log(`   ${index + 1}. Student ID: ${row.matricula}${row.nombre_abr ? ` - ${row.nombre_abr}` : ''}`)
      })
    } else {
      console.log('No active rows in the table')
      console.log('If all rows have activo=false, activate some before booking')
    }

    return true
  } catch (err) {
    console.error('Error:', err.message)
    return false
  }
}

async function testMatriculaNormalization() {
  console.log('\nTesting student ID normalization...')

  try {
    const { data, error } = await supabase
      .from('students')
      .select('matricula')
      .eq('activo', true)
      .limit(1)
      .single()

    if (error || !data) {
      console.log('Could not fetch a sample student ID (no activo=true rows?)')
      return true
    }

    const exampleMatricula = data.matricula
    console.log(`Sample student ID (number): ${exampleMatricula}`)
    console.log(`Type: ${typeof exampleMatricula}`)

    const { data: originalData, error: originalError } = await supabase
      .from('students')
      .select('matricula')
      .eq('matricula', exampleMatricula)
      .eq('activo', true)
      .single()

    if (originalError || !originalData) {
      console.log('Lookup with original student ID failed')
    } else {
      console.log('Lookup with student ID (number): OK')
    }

    // Strip leading zeros: "000001" -> 1
    const testString = `00000${exampleMatricula}`
    const normalized = parseInt(testString.replace(/^0+/, '') || '0', 10)
    console.log(`Normalization test: "${testString}" -> ${normalized}`)

    const { data: normalizedData, error: normalizedError } = await supabase
      .from('students')
      .select('matricula')
      .eq('matricula', normalized)
      .eq('activo', true)
      .single()

    if (normalizedError || !normalizedData) {
      console.log('Lookup with normalized student ID failed')
    } else {
      console.log('Lookup with normalized student ID: OK')
    }

    return true
  } catch (err) {
    console.error('Error:', err.message)
    return false
  }
}

async function runVerifications() {
  console.log('='.repeat(60))
  console.log('SUPABASE CONFIGURATION CHECK')
  console.log('='.repeat(60) + '\n')

  const connectionOk = await verifyConnection()
  if (!connectionOk) {
    console.log('\nVerification failed. Check your configuration.')
    process.exit(1)
  }

  const structureOk = await verifyTableStructure()
  if (!structureOk) {
    console.log('\nStructure check failed.')
    process.exit(1)
  }

  const dataOk = await verifyData()
  if (!dataOk) {
    console.log('\nData check failed.')
    process.exit(1)
  }

  await testMatriculaNormalization()

  console.log('\n' + '='.repeat(60))
  console.log('ALL CHECKS COMPLETED')
  console.log('='.repeat(60))
  console.log('\nSupabase configuration looks ready to use.')
}

runVerifications().catch(console.error)
