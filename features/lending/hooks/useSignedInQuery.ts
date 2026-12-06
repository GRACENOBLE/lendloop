'use client'

import { useConvexAuth, useQuery, type OptionalRestArgsOrSkip } from 'convex/react'
import type { FunctionArgs, FunctionReference, FunctionReturnType } from 'convex/server'

/**
 * `useQuery` for queries that answer differently when signed out (`tools.list` returns
 * [], `tools.get` returns null). Convex renders children before Clerk's token reaches it,
 * so a plain `useQuery` would first run signed out and flash an empty or "not found"
 * state. This holds the query (returning undefined, i.e. loading) until Convex auth has
 * settled either way.
 */
export function useSignedInQuery<Query extends FunctionReference<'query'>>(
  query: Query,
  args: FunctionArgs<Query>,
): FunctionReturnType<Query> | undefined {
  const { isLoading } = useConvexAuth()
  return useQuery(query, ...([isLoading ? 'skip' : args] as OptionalRestArgsOrSkip<Query>))
}
