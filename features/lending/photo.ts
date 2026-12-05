/** Largest photo a listing accepts; checked before uploading. */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024

/** Why a chosen file can't be a tool photo, or null when it can. */
export function photoProblem(file: File): string | null {
  if (!file.type.startsWith('image/')) return 'Choose an image file, such as a JPG or PNG.'
  if (file.size > MAX_PHOTO_BYTES) return 'Choose a photo that is 5 MB or smaller.'
  return null
}
