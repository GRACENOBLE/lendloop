// @vitest-environment edge-runtime
import { describe, expect, it } from 'vitest'
import crons from './crons'

describe('crons', () => {
  it('sweeps abandoned photo uploads every six hours', () => {
    expect(crons.isCrons).toBe(true)
    expect(Object.values(crons.crons)).toContainEqual({
      name: 'files:sweepOrphanUploads',
      args: [{}],
      schedule: { type: 'interval', hours: 6 },
    })
  })
})
