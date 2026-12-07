import { Button } from '@/components/ui/button'

interface LoadMoreButtonProps {
  /** More were asked for and haven't arrived yet. */
  loading: boolean
  onClick: () => void
}

/** "Load more" under a list, centred; disabled and saying "Loading…" while more load. */
export function LoadMoreButton({ loading, onClick }: LoadMoreButtonProps) {
  return (
    <div className="flex justify-center pt-2">
      <Button variant="outline" disabled={loading} onClick={onClick}>
        {loading ? 'Loading…' : 'Load more'}
      </Button>
    </div>
  )
}
