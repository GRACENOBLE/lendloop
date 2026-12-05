import type { Id } from '@/convex/_generated/dataModel'

/**
 * POSTs a file to a Convex upload URL (from `api.files.generateUploadUrl`) and
 * returns the id Convex assigned to the stored file.
 */
export async function uploadToConvex(file: File, uploadUrl: string): Promise<Id<'_storage'>> {
  const res = await fetch(uploadUrl, {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  })
  if (!res.ok) {
    throw new Error(`upload failed: ${res.status}`)
  }
  const { storageId } = (await res.json()) as { storageId: Id<'_storage'> }
  return storageId
}
