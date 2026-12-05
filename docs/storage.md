---
topic: storage
last_verified: 2026-12-06
sources:
  - convex/files.ts
  - lib/storage.ts
  - lib/useUpload.ts
  - convex/schema.ts
  - convex/tools.ts
  - convex/lib/lending.ts
  - features/lending/components/ListingForm.tsx
  - features/lending/components/ToolImage.tsx
  - features/lending/photo.ts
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

## Where uploads are referenced: tool photos

`tools.imageId` (`v.optional(v.id('_storage'))`) holds the `storageId` of a tool's photo.

1. `ListingForm` checks the file with `photoProblem` (`image/*`, at most 5 MB) and calls `useUpload().upload(file)` as soon as it is chosen; the preview uses `publicUrl`.
2. On submit it passes `imageId: storageId` to `tools.create`, only when the upload succeeded and the photo wasn't removed.
3. `tools.create` checks the file exists with `ctx.db.system.get('_storage', imageId)` and throws `ConvexError({ code: 'invalid_argument', message: 'image not found' })` otherwise. It also refuses a file another tool already uses (`image is in use by another listing`, via the `tools.by_image` index), since a file belongs to one tool.
4. Tool queries return `imageUrl` from `toolImageUrl` (`convex/lib/lending.ts`), which calls `ctx.storage.getUrl(tool.imageId)`; `null` when the tool has no photo.

`ToolImage` renders these URLs with `next/image` `unoptimized`, so the browser loads them straight from Convex and `next.config.ts` needs no `remotePatterns` entry for the Convex host. See [lending.md](lending.md#photos).

When editing, `tools.update` takes `imageId: <new id>` to replace the photo, `null` to remove it, or nothing to keep it, and deletes the old file (`ctx.storage.delete`) when it is replaced or removed. `tools.remove` deletes the tool's file with the tool.

Removing a freshly uploaded photo in the form, or abandoning the form, leaves that upload in storage; nothing deletes files no tool references.

## Tests
- `convex/files.test.ts` — auth check and URL lookup with `convex-test`
- `lib/storage.test.ts` — request shape and error handling with a stubbed `fetch`
- `lib/useUpload.test.ts` — hook state with `convex/react` and `lib/storage` mocked
