'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Cancel01Icon, ImageAdd01Icon, ImageUpload01Icon, Loading03Icon } from '@hugeicons/core-free-icons'
import Link from 'next/link'
import { useId, useRef, useState, type ChangeEvent } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Icon } from '@/components/common/Icon'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import type { Id } from '@/convex/_generated/dataModel'
import { useUpload } from '@/lib/useUpload'
import { cn } from '@/lib/utils'
import { CATEGORIES, CATEGORY_LABELS, CONDITIONS, CONDITION_LABELS } from '../labels'
import { photoProblem } from '../photo'
import { ToolImage } from './ToolImage'

// Same limits as tools.create and tools.update on the server.
const NAME_MAX = 80
const DESCRIPTION_MAX = 280

const listingSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Give your tool a name.')
    .max(NAME_MAX, `Keep the name to ${NAME_MAX} characters or fewer.`),
  category: z.enum(CATEGORIES, { error: 'Choose a category.' }),
  condition: z.enum(CONDITIONS, { error: 'Choose a condition.' }),
  description: z
    .string()
    .trim()
    .min(1, 'Add a short description.')
    .max(DESCRIPTION_MAX, `Keep the description to ${DESCRIPTION_MAX} characters or fewer.`),
})

type ListingInput = z.input<typeof listingSchema>
export type ListingValues = z.output<typeof listingSchema>

/**
 * What happened to the photo, in `tools.update`'s terms: a storage id for a new upload,
 * `null` when the listing's photo was removed, `undefined` when it is unchanged (or, for
 * a new listing, when there is none).
 */
export type PhotoChange = Id<'_storage'> | null | undefined

interface ListingFormProps {
  /** An existing listing to edit; leave out to list a new tool. */
  initial?: { values: ListingValues; imageUrl: string | null }
  submitLabel: string
  submittingLabel: string
  cancelHref: string
  /** Saves the listing. Handles its own errors; the form stays as it is afterwards. */
  onSubmit: (values: ListingValues, photo: PhotoChange) => Promise<void>
}

/**
 * The listing form, for a new tool (`NewListingForm`) and for editing one (`EditListing`):
 * react-hook-form + zod, and a photo uploaded as soon as it is chosen. When editing, the
 * current photo shows until it is removed or a replacement has uploaded.
 */
export function ListingForm({ initial, submitLabel, submittingLabel, cancelHref, onSubmit }: ListingFormProps) {
  const photo = useUpload()
  const [hasPhoto, setHasPhoto] = useState(false)
  // The URL of the listing's photo the user removed, if they did. Recording which photo
  // (not just "removed") keeps a photo added in another tab meanwhile from being removed.
  const [removedUrl, setRemovedUrl] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const photoInputId = useId()
  const photoInput = useRef<HTMLInputElement>(null)

  const form = useForm<ListingInput, unknown, ListingValues>({
    resolver: zodResolver(listingSchema),
    defaultValues: initial?.values ?? { name: '', description: '', category: undefined, condition: undefined },
  })
  const description = useWatch({ control: form.control, name: 'description' }) ?? ''
  const category = useWatch({ control: form.control, name: 'category' })

  // The hook keeps the last upload; only use it while a photo is chosen and it succeeded.
  const photoReady = hasPhoto && !photo.isUploading && !photo.error && photo.storageId !== null
  const uploadFailed = hasPhoto && !photo.isUploading && photo.error !== null
  const shownPhotoError = photoError ?? (uploadFailed ? "Couldn't upload that photo. Please try another." : null)
  const listingUrl = initial?.imageUrl ?? null
  const currentUrl = listingUrl !== null && listingUrl !== removedUrl ? listingUrl : null
  const showsUpload = hasPhoto && (photo.isUploading || photoReady)

  function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = '' // so choosing the same file again still fires a change
    if (!file) return
    const problem = photoProblem(file)
    setPhotoError(problem)
    if (problem) return
    setHasPhoto(true)
    void photo.upload(file)
  }

  function removePhoto() {
    setHasPhoto(false)
    if (currentUrl) setRemovedUrl(currentUrl)
    setPhotoError(null)
  }

  function photoChange(): PhotoChange {
    if (photoReady && photo.storageId) return photo.storageId
    if (listingUrl !== null && listingUrl === removedUrl) return null
    return undefined
  }

  const isSubmitting = form.formState.isSubmitting
  const pickPhoto = () => photoInput.current?.click()

  return (
    <Form {...form}>
      <form noValidate onSubmit={form.handleSubmit((values) => onSubmit(values, photoChange()))} className="space-y-6">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name</FormLabel>
              <FormControl>
                <Input placeholder="Cordless drill" maxLength={NAME_MAX} autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid gap-6 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Category</FormLabel>
                <Select value={field.value ?? ''} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="w-full" onBlur={field.onBlur}>
                      <SelectValue placeholder="Choose a category" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {CATEGORIES.map((value) => (
                      <SelectItem key={value} value={value}>
                        {CATEGORY_LABELS[value]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="condition"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Condition</FormLabel>
                <Select value={field.value ?? ''} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="w-full" onBlur={field.onBlur}>
                      <SelectValue placeholder="Choose a condition" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {CONDITIONS.map((value) => (
                      <SelectItem key={value} value={value}>
                        {CONDITION_LABELS[value]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description</FormLabel>
              <FormControl>
                <Textarea
                  rows={4}
                  placeholder="What it is, what's included, anything a borrower should know."
                  className="min-h-28"
                  {...field}
                />
              </FormControl>
              <div className="flex justify-between gap-4">
                <FormDescription>A sentence or two is plenty.</FormDescription>
                <p
                  className={cn(
                    'text-sm tabular-nums text-muted-foreground',
                    description.length > DESCRIPTION_MAX && 'font-medium text-destructive',
                  )}
                >
                  {description.length}/{DESCRIPTION_MAX}
                </p>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="space-y-2">
          <Label htmlFor={photoInputId}>
            Photo <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          {showsUpload || currentUrl ? (
            <div className="relative w-full max-w-sm">
              {showsUpload && !photoReady ? (
                <div className="flex aspect-[4/3] items-center justify-center rounded-xl border bg-muted text-sm text-muted-foreground">
                  <Icon icon={Loading03Icon} className="mr-2 size-4 animate-spin" />
                  Uploading…
                </div>
              ) : (
                <ToolImage
                  src={showsUpload ? photo.publicUrl : currentUrl}
                  category={category ?? 'other'}
                  alt={showsUpload ? 'Photo preview' : 'Current photo'}
                  className="rounded-xl border"
                />
              )}
              <div className="absolute top-2 right-2 flex gap-2">
                {!showsUpload && (
                  <Button type="button" size="sm" variant="secondary" onClick={pickPhoto} className="shadow-sm">
                    <Icon icon={ImageUpload01Icon} />
                    Replace photo
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={removePhoto}
                  disabled={photo.isUploading}
                  className="shadow-sm"
                >
                  <Icon icon={Cancel01Icon} />
                  Remove photo
                </Button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={pickPhoto}
              className="flex w-full max-w-sm flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground transition-colors outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Icon icon={ImageAdd01Icon} className="size-6" />
              <span>
                <span className="font-medium text-foreground">Add a photo</span> — JPG, PNG or WebP, up to 5 MB
              </span>
            </button>
          )}
          {/* Opened by the buttons above; kept in the accessibility tree under its label. */}
          <input
            ref={photoInput}
            id={photoInputId}
            type="file"
            accept="image/*"
            tabIndex={-1}
            onChange={handlePhoto}
            className="sr-only"
          />
          {shownPhotoError && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {shownPhotoError}
            </p>
          )}
        </div>

        <div className="flex gap-3 border-t pt-6">
          <Button type="submit" disabled={isSubmitting || photo.isUploading}>
            {isSubmitting ? submittingLabel : submitLabel}
          </Button>
          <Button asChild variant="ghost">
            <Link href={cancelHref}>Cancel</Link>
          </Button>
        </div>
      </form>
    </Form>
  )
}

/** The form's outline while the listing to edit loads. */
export function ListingFormSkeleton() {
  return (
    <div data-testid="listing-form-skeleton" aria-busy="true" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-9 w-full" />
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
      <Skeleton className="h-28 w-full" />
      <Skeleton className="aspect-[4/3] w-full max-w-sm rounded-xl" />
    </div>
  )
}
