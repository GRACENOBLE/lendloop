---
topic: storage
last_verified: 2026-12-05
sources:
  - web/convex/files.ts
  - web/lib/storage.ts
  - web/lib/useUpload.ts
---

# Storage (Convex file storage)

## Upload flow
Files go straight from the browser to Convex storage:

1. Call the `api.files.generateUploadUrl` mutation to get a short-lived upload URL. It requires a signed-in user.
2. POST the file bytes to that URL. Convex responds with `{ storageId }`.
3. Store the `storageId` in your own table, and resolve a serving URL with `api.files.getUrl` when you need to show the file.

Step 2 lives in `lib/storage.ts`. The `useUpload` hook in `lib/useUpload.ts` runs all three steps with React state.

## convex/files.ts

| Function | Kind | Auth | Returns |
|---|---|---|---|
| `generateUploadUrl` | mutation | required | upload URL (string) |
| `getUrl({ storageId })` | query | none | serving URL, or `null` if the file is gone |

To protect a file, check ownership in your own query before returning `ctx.storage.getUrl(...)`, rather than exposing `getUrl` for it.

## lib/storage.ts

### `uploadToConvex(file, uploadUrl): Promise<Id<'_storage'>>`
POSTs the file with its MIME type (`application/octet-stream` if it has none) and returns the storage id. Throws `upload failed: <status>` on a non-2xx response.

## lib/useUpload.ts

```tsx
'use client'
import { useUpload } from '@/lib/useUpload'

function AvatarPicker() {
  const { upload, isUploading, storageId, publicUrl, error } = useUpload()
  return (
    <input
      type="file"
      disabled={isUploading}
      onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
    />
  )
}
```

| Field | Meaning |
|---|---|
| `upload(file)` | Runs the flow. Never throws; failures land in `error`. |
| `isUploading` | `true` while any step is running |
| `storageId` | Id of the last successful upload; save it in your table |
| `publicUrl` | Serving URL of the last successful upload |
| `error` | Error from the last failed upload; cleared when a new upload starts |

The hook must be rendered inside `ConvexClientProvider` (already in `app/providers.tsx`).

## Tests
- `convex/files.test.ts` — auth check and URL lookup with `convex-test`
- `lib/storage.test.ts` — request shape and error handling with a stubbed `fetch`
- `lib/useUpload.test.ts` — hook state with `convex/react` and `lib/storage` mocked
