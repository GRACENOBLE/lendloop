'use client'

import { Search01Icon } from '@hugeicons/core-free-icons'
import { useConvexAuth, useQuery } from 'convex/react'
import { useRouter } from 'next/navigation'
import posthog from 'posthog-js'
import { useRef, useState } from 'react'
import { Icon } from '@/components/common/Icon'
import { Button } from '@/components/ui/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox'
import { InputGroupAddon } from '@/components/ui/input-group'
import { api } from '@/convex/_generated/api'
import type { PublicTool } from '@/convex/tools'
import { useDebouncedValue } from '@/lib/useDebouncedValue'
import { cn } from '@/lib/utils'
import { useToolFilters } from '../hooks/useToolFilters'
import { CATEGORY_LABELS } from '../labels'
import { ToolImage } from './ToolImage'

/** A row in the list: a matching tool, or the last row, which searches the board. */
type Suggestion = { kind: 'tool'; tool: PublicTool } | { kind: 'search'; query: string }

const SUGGEST_DELAY_MS = 150

interface ToolSearchComboboxProps {
  /**
   * Searches for the typed text: Enter with nothing highlighted, the last row, or the
   * Search button. By default it writes `?q=` to the current URL (the home page's feed).
   */
  onSearch?: (value: string) => void
  /** `lg`: the home hero's big white box, with a Search button. */
  size?: 'default' | 'lg'
  /** The default box's fill: muted on a white bar (the dashboard's), white on a muted one. */
  surface?: 'muted' | 'white'
  placeholder?: string
  className?: string
}

/**
 * Tool search on shadcn's Combobox (Base UI): the signed-in top bar's, and (size `lg`) the
 * home hero's. As you type it suggests up to six tools by name, within the picked
 * categories: `tools.suggest` when signed in, `tools.suggestPublic` (available tools only)
 * when not. Each opens its page, which asks a signed-out visitor to sign in first and then
 * goes on to it (proxy.ts). Then a "Search for “…”" row searches. Enter with no suggestion
 * highlighted also searches. The box shows `?q=`. It reads the URL, so render it inside a
 * Suspense boundary.
 */
export function ToolSearchCombobox({
  onSearch,
  size = 'default',
  surface = 'muted',
  placeholder = 'Search tools',
  className,
}: ToolSearchComboboxProps) {
  const router = useRouter()
  const { search, categories, setSearch } = useToolFilters()
  const runSearch = onSearch ?? ((query: string) => void setSearch(query))
  const [value, setValue] = useState(search)
  // Follow the URL when the search changes elsewhere, e.g. "Clear search".
  const [shown, setShown] = useState(search)
  if (search !== shown) {
    setShown(search)
    setValue(search)
  }
  const [open, setOpen] = useState(false)
  // Whether a row is highlighted, so Enter knows whether to pick it or search the board.
  const [hasHighlight, setHasHighlight] = useState(false)
  // The list opens under the whole box (icon included), not just the text input.
  const anchor = useRef<HTMLFormElement>(null)

  // Ask once typing pauses, and not before Convex knows whether there's a sign-in: then
  // the signed-in query or the public one, never both.
  const query = value.trim()
  const term = useDebouncedValue(query, SUGGEST_DELAY_MS)
  const { isLoading, isAuthenticated } = useConvexAuth()
  const args = term && !isLoading ? { search: term, ...(categories.length ? { categories } : {}) } : 'skip'
  const signedIn = useQuery(api.tools.suggest, isAuthenticated ? args : 'skip')
  const signedOut = useQuery(api.tools.suggestPublic, isAuthenticated ? 'skip' : args)
  const results = isAuthenticated ? signedIn : signedOut
  // While the next term loads, keep showing the last results rather than emptying the list.
  const [kept, setKept] = useState<{ term: string; tools: PublicTool[] }>({ term: '', tools: [] })
  if (results !== undefined && kept.term !== term) setKept({ term, tools: results })
  const tools = term ? (results ?? kept.tools) : []

  const searchBoard = () => {
    const submittedQuery = value.trim()
    setOpen(false)
    // A blank submit still runs: it clears the search, or opens the whole board from another page.
    if (submittedQuery) {
      posthog.capture('tool_search_submitted', {
        query_length: submittedQuery.length,
        category_filter_count: categories.length,
      })
    }
    runSearch(value)
  }

  const items: Suggestion[] = query
    ? [...tools.map((tool) => ({ kind: 'tool' as const, tool })), { kind: 'search', query }]
    : []

  return (
    <Combobox<Suggestion>
      items={items}
      // The server already matched the names; show its order as is.
      filter={null}
      inputValue={value}
      // Only the visitor's own typing (deleting included) changes the box. Base UI also
      // empties it as the list closes ('input-clear': Escape, a click outside such as on
      // Search), which would wipe the search before it's sent.
      onInputValueChange={(next, { reason }) => {
        if (reason === 'input-change') setValue(next)
      }}
      value={null}
      onValueChange={(picked) => {
        if (!picked) return
        setOpen(false)
        if (picked.kind === 'tool') {
          setValue(search)
          router.push(`/tools/${picked.tool._id}`)
        } else {
          posthog.capture('tool_search_submitted', {
            query_length: picked.query.length,
            category_filter_count: categories.length,
          })
          runSearch(picked.query)
        }
      }}
      itemToStringLabel={(item) => (item.kind === 'tool' ? item.tool.name : item.query)}
      onItemHighlighted={(item) => setHasHighlight(item !== undefined)}
      open={open && query !== ''}
      onOpenChange={setOpen}
    >
      <form
        ref={anchor}
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          searchBoard()
        }}
        className={cn('w-full', className)}
      >
        <ComboboxInput
          showTrigger={false}
          aria-label="Search tools"
          placeholder={placeholder}
          maxLength={100}
          // Enter with a suggestion highlighted picks it (Base UI). With none, search the
          // board: the open list keeps Enter from submitting the form, so do it here.
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || hasHighlight) return
            event.preventDefault()
            searchBoard()
          }}
          className={
            size === 'lg'
              ? // The hero's box: white with a soft shadow on the muted panel, the text a size up.
                'h-13 w-full rounded-xl border-0 bg-background pr-1.5 shadow-sm dark:bg-background [&_input]:text-base md:[&_input]:text-base'
              : cn(
                  'h-9 w-full border-0',
                  surface === 'white' ? 'bg-background dark:bg-background' : 'bg-muted dark:bg-muted',
                )
          }
        >
          <InputGroupAddon className={size === 'lg' ? 'pl-3.5' : undefined}>
            <Icon icon={Search01Icon} />
          </InputGroupAddon>
          {size === 'lg' && (
            <InputGroupAddon align="inline-end" className="pr-0 has-[>button]:mr-0">
              <Button type="submit" className="h-10 rounded-lg px-4">
                Search
              </Button>
            </InputGroupAddon>
          )}
        </ComboboxInput>
      </form>
      <ComboboxContent anchor={anchor}>
        <ComboboxList>
          {(item: Suggestion) =>
            item.kind === 'tool' ? (
              <ComboboxItem key={item.tool._id} value={item} className="pr-1.5">
                <ToolImage
                  src={item.tool.imageUrl}
                  category={item.tool.category}
                  alt=""
                  className="aspect-square size-8 shrink-0 rounded-md"
                  iconClassName="size-4"
                />
                <span className="min-w-0 flex-1 truncate">{item.tool.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{CATEGORY_LABELS[item.tool.category]}</span>
              </ComboboxItem>
            ) : (
              <ComboboxItem key="search" value={item} className="pr-1.5">
                <span className="flex size-8 shrink-0 items-center justify-center">
                  <Icon icon={Search01Icon} className="text-muted-foreground" />
                </span>
                <span className="min-w-0 flex-1 truncate">Search for “{item.query}”</span>
              </ComboboxItem>
            )
          }
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
