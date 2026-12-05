import type { AuthConfig } from 'convex/server'

// Convex verifies Clerk session tokens issued for the Convex audience. In Clerk, activate
// the Convex integration (or create a JWT template named "convex"), then set the
// Frontend API URL on the deployment:
//   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN!,
      applicationID: 'convex',
    },
  ],
} satisfies AuthConfig
