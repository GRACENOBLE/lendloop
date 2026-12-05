'use client'

import { usePathname } from 'next/navigation'
import { Fragment } from 'react'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { groupLabels, isActivePath, navItems } from './AppSidebar'

/** Pages (and the pages under them) whose top bar shows a breadcrumb in place of the tool search and filter. */
const CRUMB_PAGES = ['/incoming', '/admin']

export interface Crumb {
  label: string
}

/** Whether this page's top bar trades the search for a breadcrumb. */
export function showsCrumbs(pathname: string) {
  return CRUMB_PAGES.some((page) => isActivePath(pathname, page))
}

/** The sidebar group, then the page, as the sidebar files it; nothing outside the nav. */
export function crumbsFor(pathname: string): Crumb[] {
  const item = navItems.find(({ url }) => isActivePath(pathname, url))
  return item ? [{ label: groupLabels[item.group] }, { label: item.title }] : []
}

/**
 * Where you are, beside the sidebar toggle, on the pages in CRUMB_PAGES (shadcn's
 * Breadcrumb, after Gigz's header crumbs). The group isn't a page, so it is plain text;
 * the last crumb is the page itself. Elsewhere it renders nothing and the search shows.
 */
export function HeaderCrumbs() {
  const pathname = usePathname()
  const crumbs = showsCrumbs(pathname) ? crumbsFor(pathname) : []
  if (crumbs.length === 0) return null

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {crumbs.map((crumb, i) => (
          <Fragment key={crumb.label}>
            {i > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem className="min-w-0">
              {i === crumbs.length - 1 ? (
                <BreadcrumbPage className="truncate">{crumb.label}</BreadcrumbPage>
              ) : (
                <span className="truncate">{crumb.label}</span>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
