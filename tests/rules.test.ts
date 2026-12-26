import { describe, expect, test } from 'vitest'
import { createActivationCode, normalizeCode } from '@/lib/server/pin/codes'
import { isObviousPin } from '@/lib/server/pin/pin'

describe('isObviousPin', () => {
  test.each(['123456', '000000', '999999', '654321', '012345', '121212', '123123'])('rejects %s', (pin) => {
    expect(isObviousPin(pin)).toBe(true)
  })

  test.each(['482915', '190384', '271828'])('accepts %s', (pin) => {
    expect(isObviousPin(pin)).toBe(false)
  })
})

describe('activation codes', () => {
  test('are long, grouped and different each time', () => {
    const code = createActivationCode()

    expect(code).toMatch(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/)
    expect(createActivationCode()).not.toBe(code)
  })

  test('tolerate how people type them', () => {
    expect(normalizeCode(' abcd-efgh ojil ')).toBe('ABCDEFGH0J11')
  })
})
