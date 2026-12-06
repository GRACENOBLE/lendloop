---
topic: storage
last_verified: 2026-12-06
sources:
  - convex/files.ts
  - convex/crons.ts
  - convex/files.test.ts
  - convex/crons.test.ts
  - lib/storage.ts
  - lib/useUpload.ts
  - convex/schema.ts
  - convex/tools.ts
  - convex/lib/lending.ts
  - features/lending/components/ListingForm.tsx
  - features/lending/components/NewListingForm.tsx
  - features/lending/components/EditListing.tsx
  - features/lending/components/ToolImage.tsx
  - features/lending/photo.ts
---

# Storage (Convex file storage)

## Upload flow
Files go straight from the browser to Convex storage:

1. Call the `api.files.generateUploadUrl` mutation to get a short-lived upload URL. It requires a signed-in user.
2. POST the file bytes to that URL. Convex responds with `{ storageId }`.
3. Store the `storageId` in your own table, and resolve a serving URL with `api.files.getUrl` when you need to show the file.

> **Warning: only `tools.imageId` counts as a reference.** `files.sweepOrphanUploads` deletes every upload older than 24 h that no tool uses (`tools.by_image`). A new feature that stores files anywhere else (another table, another field) must also be checked by the sweep (add an indexed lookup to its loop in `convex/files.ts`, with a test in `convex/files.test.ts`), or its files will be deleted. See [Orphan sweep](#orphan-sweep).

Step 2 lives in `lib/storage.ts`. The `useUpload` hook in `lib/useUpload.ts` runs all three steps with React state.

## convex/files.ts

| Function | Kind | Auth | Returns |
|---|---|---|---|
| `generateUploadUrl` | mutation | required | upload URL (string) |
| `getUrl({ storageId })` | query | none | serving URL, or `null` if the file is gone |
| `sweepOrphanUploads({ cursor? })` | internal mutation | not callable from clients | number of files deleted in this batch |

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

1. `ListingForm` (used by `NewListingForm` and `EditListing`) checks the file with `photoProblem` (`image/*`, at most 5 MB) and calls `useUpload().upload(file)` as soon as it is chosen; the preview uses `publicUrl`.
2. On submit the storage id goes to `tools.create` or `tools.update` as `imageId`, only when the upload succeeded and the photo wasn't removed (`update` also takes `null` to remove the photo).
3. Both run `requireImage` (`convex/tools.ts`) on a new id:
   - the file must exist (`ctx.db.system.get('_storage', imageId)`), else `ConvexError({ code: 'invalid_argument', message: 'image not found' })`;
   - no listing may use it yet (`tools.by_image`), else `invalid_argument`, `image is already in use`. This applies to any owner's listings, the caller's other listings included.

   `tools.update` checks only when the photo changes; passing the tool's current `imageId` is accepted.
4. `tools.update` (replaced or removed photo) and `tools.remove` delete the old file from storage. Because a photo belongs to one listing, that never takes another listing's photo with it.
5. Tool queries return `imageUrl` from `toolImageUrl` (`convex/lib/lending.ts`), which calls `ctx.storage.getUrl(tool.imageId)`; `null` when the tool has no photo.

`ToolImage` renders these URLs with `next/image` `unoptimized`, so the browser loads them straight from Convex and `next.config.ts` needs no `remotePatterns` entry for the Convex host. See [lending.md](lending.md#photos).

## Orphan sweep

Removing a photo in the form before saving, replacing it before saving, or abandoning the form leaves the upload in storage with no listing. `files.sweepOrphanUploads` (`convex/files.ts`) deletes these; `convex/crons.ts` runs it every 6 hours:

```ts
crons.interval('sweep orphan uploads', { hours: 6 }, internal.files.sweepOrphanUploads, {})
```

- Reads `_storage` oldest first (`ctx.db.system.query('_storage').order('asc').paginate(...)`), `SWEEP_BATCH_SIZE` (100) files per run.
- Stops at the first file younger than `ORPHAN_GRACE_MS` (24 h): an upload in an open form is kept.
- Keeps files a tool uses (`tools.by_image`); deletes the rest.
- After a full batch with more to read, schedules itself with the next cursor (`ctx.scheduler.runAfter(0, internal.files.sweepOrphanUploads, { cursor: continueCursor })`).

An upload sits for between 24 and about 30 hours before it is deleted. A form left open longer than that and then saved fails with `image not found`.

**Only `tools.imageId` references storage.** Any future feature that stores files must reference them in a way the sweep checks, by adding a lookup through an index to the loop in `sweepOrphanUploads`, or the sweep will delete them. See [convex.md](convex.md#scheduled-jobs-convexcronsts).

## Tests
- `convex/files.test.ts` — auth check and URL lookup with `convex-test`; `sweepOrphanUploads` with fake timers (`vi.useFakeTimers`, `vi.setSystemTime`) and `t.finishAllScheduledFunctions(vi.runAllTimers)` for the self-scheduled batches (see [convex.md](convex.md#testing))
- `convex/crons.test.ts` — the cron definition (`crons.crons`)
- `convex/tools.test.ts` — `image not found` and `image is already in use` on `create` and `update`
- `lib/storage.test.ts` — request shape and error handling with a stubbed `fetch`
- `lib/useUpload.test.ts` — hook state with `convex/react` and `lib/storage` mocked
