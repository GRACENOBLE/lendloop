// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { api } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

describe('files', () => {
  it('generateUploadUrl requires sign-in', async () => {
    const t = convexTest(schema, modules)
    await expect(t.mutation(api.files.generateUploadUrl, {})).rejects.toThrow()
    const url = await t
      .withIdentity({ subject: 'alice', issuer: 'https://securetoken.google.com/test-project' })
      .mutation(api.files.generateUploadUrl, {})
    expect(typeof url).toBe('string')
  })

  it('getUrl returns a URL for a stored file', async () => {
    const t = convexTest(schema, modules)
    const storageId = await t.run((ctx) => ctx.storage.store(new Blob(['hello'])))
    expect(await t.query(api.files.getUrl, { storageId })).toEqual(expect.any(String))
  })
})
