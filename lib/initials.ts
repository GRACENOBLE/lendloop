/** Up to two initials from the name, else the email's first letter, else "?". */
export function initialsOf(name: string | null | undefined, email: string | null | undefined) {
  const words = name?.trim().split(/\s+/).filter(Boolean) ?? []
  if (words.length) return words.slice(0, 2).map((word) => word[0].toUpperCase()).join('')
  return email?.[0]?.toUpperCase() ?? '?'
}
