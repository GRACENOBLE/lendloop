'use client'

import { Search01Icon } from '@hugeicons/core-free-icons'
import { useConvexAuth, useQuery } from 'convex/react'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { Icon } from '@/components/common/Icon'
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
  /** Searches the board for the typed text: Enter with nothing highlighted, or the last row. */
  onSearch: (value: string) => void
  className?: string
}

/**
 * The signed-in top bar's tool search, on shadcn's Combobox (Base UI). As you type it
 * suggests up to six tools by name (`tools.suggest`, within the board's picked
 * categories), each opening its page, then a "Search for “…”" row that searches the
 * board. Enter with no suggestion highlighted also searches the board. The box shows the
 * board's `?q=`. It reads the URL, so render it inside a Suspense boundary.
 */
export function ToolSearchCombobox({ onSearch, className }: ToolSearchComboboxProps) {
  const router = useRouter()
  const { search, categories } = useToolFilters()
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

  // Ask once typing pauses, and not before Convex has the sign-in token (signed out,
  // suggest answers []).
  const query = value.trim()
  const term = useDebouncedValue(query, SUGGEST_DELAY_MS)
  const { isLoading } = useConvexAuth()
  const results = useQuery(
    api.tools.suggest,
    term && !isLoading ? { search: term, ...(categories.length ? { categories } : {}) } : 'skip',
  )
  // While the next term loads, keep showing the last results rather than emptying the list.
  const [kept, setKept] = useState<{ term: string; tools: PublicTool[] }>({ term: '', tools: [] })
  if (results !== undefined && kept.term !== term) setKept({ term, tools: results })
  const tools = term ? (results ?? kept.tools) : []

  const searchBoard = () => {
    setOpen(false)
    onSearch(value)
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
          onSearch(picked.query)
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
          placeholder="Search tools"
          maxLength={100}
          // Enter with a suggestion highlighted picks it (Base UI). With none, search the
          // board: the open list keeps Enter from submitting the form, so do it here.
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || hasHighlight) return
            event.preventDefault()
            searchBoard()
          }}
          className="h-9 w-full border-0 bg-muted dark:bg-muted"
        >
          <InputGroupAddon>
            <Icon icon={Search01Icon} />
          </InputGroupAddon>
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
