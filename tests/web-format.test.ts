import { describe, expect, test } from 'vitest'
import { dayOf, inviteMessage, monthLabel, shiftMonth } from '@/lib/web/format'

describe('formats', () => {
  test('names months and moves across years', () => {
    expect([monthLabel('2026-12'), shiftMonth('2026-12', 1), shiftMonth('2027-01', -1)])
      .toEqual(['diciembre de 2026', '2027-01', '2026-12'])
  })

  test('writes a date as a day of the phone', () => {
    expect(dayOf(new Date(2026, 2, 31, 23, 30))).toBe('2026-03-31')
  })

  test('the invitation carries the code as text and a link without it', () => {
    const message = inviteMessage('Tío', 'ABCD-1234', 'https://app.test')

    expect(message).toContain('ABCD-1234')
    expect(message).toContain('https://app.test/activar')
    expect(message).not.toMatch(/activar\S*ABCD/)
  })
})
