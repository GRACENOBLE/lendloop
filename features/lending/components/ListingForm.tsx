'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from 'convex/react'
import { Cancel01Icon, ImageAdd01Icon, Loading03Icon } from '@hugeicons/core-free-icons'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useRef, useState, type ChangeEvent } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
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
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'
import type { ToolDetail } from '@/convex/tools'
import { useUpload } from '@/lib/useUpload'
import { cn } from '@/lib/utils'
import { errorMessage } from '../errors'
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
type ListingValues = z.output<typeof listingSchema>

/**
 * Lists a tool owned by the caller, or with `tool`, edits that listing (the caller's own;
 * `tools.update` refuses anyone else). The photo uploads as soon as it is chosen; when
 * editing, the current photo stays unless it is removed or replaced.
 */
export function ListingForm({ tool }: { tool?: ToolDetail }) {
  const router = useRouter()
  const create = useMutation(api.tools.create)
  const update = useMutation(api.tools.update)
  const photo = useUpload()
  // The listing's photo while it is kept; null once removed or replaced, and when creating.
  const [currentPhoto, setCurrentPhoto] = useState(tool?.imageUrl ?? null)
  const [hasPhoto, setHasPhoto] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const photoInputId = useId()
  const photoInput = useRef<HTMLInputElement>(null)

  const form = useForm<ListingInput, unknown, ListingValues>({
    resolver: zodResolver(listingSchema),
    defaultValues: tool
      ? { name: tool.name, description: tool.description, category: tool.category, condition: tool.condition }
      : { name: '', description: '', category: undefined, condition: undefined },
  })
  const description = useWatch({ control: form.control, name: 'description' }) ?? ''
  const category = useWatch({ control: form.control, name: 'category' })

  // The hook keeps the last upload; only use it while a photo is chosen and it succeeded.
  const photoReady = hasPhoto && !photo.isUploading && !photo.error && photo.storageId !== null
  const uploadFailed = hasPhoto && !photo.isUploading && photo.error !== null
  const shownPhotoError = photoError ?? (uploadFailed ? "Couldn't upload that photo. Please try another." : null)

  function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = '' // so choosing the same file again still fires a change
    if (!file) return
    const problem = photoProblem(file)
    setPhotoError(problem)
    if (problem) return
    setCurrentPhoto(null)
    setHasPhoto(true)
    void photo.upload(file)
  }

  function removePhoto() {
    setHasPhoto(false)
    setPhotoError(null)
  }

  const newPhotoId = photoReady ? photo.storageId : null

  async function onSubmit(values: ListingValues) {
    if (!tool) {
      try {
        await create({ ...values, ...(newPhotoId ? { imageId: newPhotoId } : {}) })
        toast.success(`${values.name} is on the board.`)
        router.push('/listings')
      } catch (err) {
        toast.error(errorMessage(err, "Couldn't list your tool. Please try again."))
      }
      return
    }
    // A new upload replaces the photo; null removes one the listing had; otherwise keep it.
    let imageId: Id<'_storage'> | null | undefined
    if (newPhotoId) imageId = newPhotoId
    else if (tool.imageUrl && !currentPhoto) imageId = null
    try {
      await update({ toolId: tool._id, ...values, ...(imageId !== undefined ? { imageId } : {}) })
      toast.success(`Saved ${values.name}.`)
      router.push(`/tools/${tool._id}`)
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't save your changes. Please try again."))
    }
  }

  const isSubmitting = form.formState.isSubmitting

  return (
    <Form {...form}>
      <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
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
          {currentPhoto ? (
            <div className="relative w-full max-w-sm">
              <ToolImage
                src={currentPhoto}
                category={category ?? 'other'}
                alt="Current photo"
                className="rounded-xl border"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setCurrentPhoto(null)}
                className="absolute top-2 right-2 shadow-sm"
              >
                <Icon icon={Cancel01Icon} />
                Remove photo
              </Button>
            </div>
          ) : hasPhoto && (photo.isUploading || photoReady) ? (
            <div className="relative w-full max-w-sm">
              {photoReady && photo.publicUrl ? (
                <ToolImage
                  src={photo.publicUrl}
                  category={category ?? 'other'}
                  alt="Photo preview"
                  className="rounded-xl border"
                />
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center rounded-xl border bg-muted text-sm text-muted-foreground">
                  <Icon icon={Loading03Icon} className="mr-2 size-4 animate-spin" />
                  Uploading…
                </div>
              )}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={removePhoto}
                disabled={photo.isUploading}
                className="absolute top-2 right-2 shadow-sm"
              >
                <Icon icon={Cancel01Icon} />
                Remove photo
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => photoInput.current?.click()}
              className="flex w-full max-w-sm flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground transition-colors outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Icon icon={ImageAdd01Icon} className="size-6" />
              <span>
                <span className="font-medium text-foreground">Add a photo</span> — JPG, PNG or WebP, up to 5 MB
              </span>
            </button>
          )}
          {/* Opened by the button above; kept in the accessibility tree under its label. */}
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
            {tool ? (isSubmitting ? 'Saving…' : 'Save changes') : isSubmitting ? 'Listing…' : 'List tool'}
          </Button>
          <Button asChild variant="ghost">
            <Link href={tool ? `/tools/${tool._id}` : '/listings'}>Cancel</Link>
          </Button>
        </div>
      </form>
    </Form>
  )
}
