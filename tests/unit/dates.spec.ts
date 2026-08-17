import { describe, it, expect } from 'vitest'
import { computeDueDate, daysUntil, toIsoDate } from '../../shared/dates'

describe('computeDueDate', () => {
  it('subtracts the offset from the application deadline', () => {
    expect(computeDueDate('2027-01-15', 45)).toBe('2026-12-01')
  })

  it('returns the deadline itself when the offset is zero', () => {
    expect(computeDueDate('2027-01-15', 0)).toBe('2027-01-15')
  })

  it('crosses a year boundary correctly', () => {
    expect(computeDueDate('2027-01-05', 10)).toBe('2026-12-26')
  })

  it('handles a leap day without drifting', () => {
    expect(computeDueDate('2028-03-01', 1)).toBe('2028-02-29')
  })

  it('is stable regardless of the local timezone offset', () => {
    // A machine on UTC-X would roll this back a day if the maths used local time.
    expect(computeDueDate('2027-01-01', 0)).toBe('2027-01-01')
    expect(computeDueDate('2027-12-31', 0)).toBe('2027-12-31')
  })

  it('rejects a malformed deadline', () => {
    expect(() => computeDueDate('15/01/2027', 10)).toThrow(/YYYY-MM-DD/)
  })

  it('rejects a non-integer offset', () => {
    expect(() => computeDueDate('2027-01-15', 1.5)).toThrow(/integer/)
  })
})

describe('daysUntil', () => {
  it('counts whole days forward', () => {
    expect(daysUntil('2027-01-01', '2027-01-15')).toBe(14)
  })

  it('returns zero for the same day', () => {
    expect(daysUntil('2027-01-01', '2027-01-01')).toBe(0)
  })

  it('returns a negative count for a date in the past', () => {
    expect(daysUntil('2027-01-10', '2027-01-01')).toBe(-9)
  })
})

describe('toIsoDate', () => {
  it('formats a Date as a UTC calendar date', () => {
    expect(toIsoDate(new Date('2027-01-15T23:30:00.000Z'))).toBe('2027-01-15')
  })
})
