'use client'

import { useEffect } from 'react'
import { useConvexAuth, useMutation } from 'convex/react'
import type { MessagePayload } from 'firebase/messaging'
import { api } from '@/convex/_generated/api'
import { requestPermissionAndGetToken, onForegroundMessage } from '@/lib/fcm'

/**
 * Once the user is signed in to Convex, requests push notification permission,
 * obtains the FCM token, and registers it with `notifications.registerFcmToken`.
 * Optionally subscribes to foreground messages.
 *
 * onMessage: called for each foreground push message received.
 */
export function useFCM({ onMessage }: { onMessage?: (payload: MessagePayload) => void } = {}): void {
  const { isAuthenticated } = useConvexAuth()
  const registerFcmToken = useMutation(api.notifications.registerFcmToken)

  useEffect(() => {
    if (!isAuthenticated) return
    let cancelled = false

    requestPermissionAndGetToken()
      .then(async (token) => {
        if (!token || cancelled) return
        await registerFcmToken({ token, platform: 'web' })
      })
      .catch((err: unknown) => console.error('FCM token registration error:', err))

    return () => {
      cancelled = true
    }
  }, [isAuthenticated, registerFcmToken])

  useEffect(() => {
    if (!onMessage) return
    return onForegroundMessage(onMessage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
