'use client'

import { useState, useCallback, useRef } from 'react'
import { useConvex, useMutation } from 'convex/react'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'
import { uploadToConvex } from '@/lib/storage'

export interface UploadState {
  isUploading: boolean
  storageId: Id<'_storage'> | null
  publicUrl: string | null
  error: Error | null
  upload: (file: File) => Promise<void>
}

/**
 * React hook for uploading a file to Convex storage: get an upload URL → POST the
 * file → resolve its serving URL. The signed-in user is authenticated by the Convex
 * client, so no token is passed in.
 *
 * Save `storageId` in your own tables; `publicUrl` is for immediate display.
 *
 * When uploads overlap (a second file chosen before the first finished), only the latest
 * one updates the state, and `isUploading` stays true until that one is done.
 */
export function useUpload(): UploadState {
  const convex = useConvex()
  const generateUploadUrl = useMutation(api.files.generateUploadUrl)
  const [isUploading, setIsUploading] = useState(false)
  const [storageId, setStorageId] = useState<Id<'_storage'> | null>(null)
  const [publicUrl, setPublicUrl] = useState<string | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const latestAttempt = useRef(0)

  const upload = useCallback(
    async (file: File) => {
      const attempt = ++latestAttempt.current
      const isLatest = () => attempt === latestAttempt.current
      setIsUploading(true)
      setError(null)
      try {
        const uploadUrl = await generateUploadUrl()
        const id = await uploadToConvex(file, uploadUrl)
        const url = await convex.query(api.files.getUrl, { storageId: id })
        if (!isLatest()) return
        setStorageId(id)
        setPublicUrl(url)
      } catch (err) {
        if (isLatest()) setError(err instanceof Error ? err : new Error(String(err)))
      } finally {
        if (isLatest()) setIsUploading(false)
      }
    },
    [convex, generateUploadUrl],
  )

  return { isUploading, storageId, publicUrl, error, upload }
}
