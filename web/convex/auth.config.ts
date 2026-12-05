import type { AuthConfig } from 'convex/server'

// Firebase Auth ID tokens are standard RS256 JWTs. Convex verifies them against
// Firebase's public keys, so clients send the same ID token they already have.
// Set FIREBASE_PROJECT_ID on the deployment: `npx convex env set FIREBASE_PROJECT_ID <id>`.
const projectId = process.env.FIREBASE_PROJECT_ID

export default {
  providers: [
    {
      type: 'customJwt',
      issuer: `https://securetoken.google.com/${projectId}`,
      jwks: 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
      algorithm: 'RS256',
      applicationID: projectId,
    },
  ],
} satisfies AuthConfig
