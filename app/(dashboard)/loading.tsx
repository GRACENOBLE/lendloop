import { PageLoader } from '@/components/common/PageLoader'

/**
 * Shown in the content area the moment a sidebar link is clicked, while the page's server
 * render is on its way; the sidebar and top bar stay. The page then shows its own skeleton
 * while its Convex data loads, then the data.
 */
export default function DashboardLoading() {
  return (
    <div className="flex flex-1 items-center justify-center">
      <PageLoader />
    </div>
  )
}
