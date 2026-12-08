import type { Metadata } from 'next'
import Link from 'next/link'
import { ContactEmail, LegalPage, type LegalSection } from '@/components/legal/LegalPage'
import { LEGAL } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Privacy policy · LendLoop',
  description: 'What LendLoop collects, why, who can see it, and your rights over it.',
}

const sections: LegalSection[] = [
  {
    id: 'who-we-are',
    title: 'Who we are',
    body: (
      <>
        <p>
          LendLoop ({LEGAL.siteUrl.replace('https://', '')}) is run by <strong>{LEGAL.operator}</strong>, based in{' '}
          {LEGAL.country}, who decides how your personal data is used and is responsible for it (the &ldquo;data
          controller&rdquo;). In this policy, &ldquo;we&rdquo; and &ldquo;us&rdquo; mean {LEGAL.operator} running
          LendLoop.
        </p>
        <p>
          For any question about this policy or your data, email <ContactEmail />.
        </p>
      </>
    ),
  },
  {
    id: 'what-we-collect',
    title: 'What we collect',
    body: (
      <>
        <p>We only collect what LendLoop needs to work:</p>
        <ul>
          <li>
            <strong>Your account:</strong> your name, email address and profile photo, from the details you sign
            up with or from your Google account if you use Sign in with Google. Your password is handled by our sign-in
            provider, Clerk; we never see or store it.
          </li>
          <li>
            <strong>Your listings:</strong> the tools you list, with their name, description, category, condition and
            photo.
          </li>
          <li>
            <strong>Your borrowing:</strong> the requests you send and receive, their dates and status (pending,
            approved, declined or returned), and the tools you save.
          </li>
          <li>
            <strong>Notification records:</strong> whether each email about a loan was sent, and when.
          </li>
          <li>
            <strong>Technical data:</strong> the cookies that keep you signed in, a cookie that remembers whether
            the sidebar is open, and the logs our hosting providers keep when pages and functions run, such as IP address,
            browser and time. We also count visits with Cloudflare Web Analytics, which doesn&apos;t use cookies or track
            you across other sites.
          </li>
          <li>
            <strong>How you use LendLoop:</strong> with PostHog, the pages you visit, what you click, and actions such
            as listing a tool, saving one or requesting a loan, with your browser and device type. Once you sign in,
            this is linked to your account and your name and email address. PostHog keeps a cookie to recognise your
            browser between visits. We don&apos;t use it to track you across other sites.
          </li>
        </ul>
        <p>We don&apos;t collect payment details, your location, or your contacts.</p>
      </>
    ),
  },
  {
    id: 'how-we-use-it',
    title: 'How we use it',
    body: (
      <>
        <ul>
          <li>To create your account and keep you signed in.</li>
          <li>To show tools on the board, and to let neighbours ask to borrow them and owners approve or decline.</li>
          <li>
            To email you about your loans: when someone asks to borrow your tool, when your request is approved or
            declined, when a loan is marked returned, and a reminder when something you borrowed is overdue.
          </li>
          <li>To keep LendLoop safe: preventing abuse, removing listings that break our terms, and fixing problems.</li>
          <li>
            To understand how LendLoop is used and where it gets in the way, so we can improve it. For this we can see
            what a signed-in member did in LendLoop, not only totals.
          </li>
        </ul>
        <p>
          We use your data because you asked us to provide the service (your account and loans), because we have a
          legitimate interest in keeping it secure and working, or with your consent, which you can withdraw at any
          time. We don&apos;t use your data for advertising, and we <strong>do not sell</strong> it or share it for
          others&apos; marketing.
        </p>
      </>
    ),
  },
  {
    id: 'who-can-see-it',
    title: 'Who can see your information',
    body: (
      <ul>
        <li>
          <strong>Anyone, signed out:</strong> the name, category and photo of tools that are available. Not who owns
          them.
        </li>
        <li>
          <strong>Signed-in members:</strong> your listings, with your name, and a Trusted lender mark if you have
          one.
        </li>
        <li>
          <strong>The other person in a loan:</strong> when you ask to borrow a tool, its owner sees your name and the
          dates you asked for; you see the owner&apos;s name. Emails about the loan name the other person.
        </li>
        <li>
          <strong>LendLoop&apos;s administrators:</strong> all loans, so they can help resolve problems, remove
          listings and mark Trusted lenders.
        </li>
      </ul>
    ),
  },
  {
    id: 'service-providers',
    title: 'Services we use',
    body: (
      <>
        <p>These companies process data for us, only to provide their part of LendLoop:</p>
        <ul>
          <li>
            <strong>Clerk:</strong> sign-in and accounts.
          </li>
          <li>
            <strong>Convex:</strong> our database and photo storage.
          </li>
          <li>
            <strong>Vercel:</strong> hosting for the website.
          </li>
          <li>
            <strong>Cloudflare:</strong> our domain, network security and visit counts.
          </li>
          <li>
            <strong>n8n</strong>, running on <strong>Railway</strong>, with <strong>Google (Gmail)</strong>: sending
            our emails about loans.
          </li>
          <li>
            <strong>Google:</strong> Sign in with Google, if you choose it.
          </li>
          <li>
            <strong>PostHog:</strong> how LendLoop is used: the pages visited and actions taken, linked to your account.
          </li>
          <li>
            <strong>Sentry:</strong> error reports when something breaks: what failed, the page or request it
            happened on, and your browser and device type. Not your name, email address or IP address.
          </li>
        </ul>
        <p>
          Some of these providers store or process data outside {LEGAL.country}, including in the United States. We
          choose providers that protect data with safeguards comparable to those required in {LEGAL.country}.
        </p>
      </>
    ),
  },
  {
    id: 'how-long-we-keep-it',
    title: 'How long we keep it',
    body: (
      <p>
        We keep your data while your account is open. If you ask us to delete your account, we delete it with your
        listings, saved tools and the usage data PostHog holds about you, and remove your details from loans, unless
        we must keep a record to resolve a dispute or comply with the law. Copies in our providers&apos; backups and
        logs expire on their own schedules, usually within weeks.
      </p>
    ),
  },
  {
    id: 'your-rights',
    title: 'Your rights',
    body: (
      <>
        <p>
          Under {LEGAL.country}&apos;s Data Protection and Privacy Act, 2019, you have the right to:
        </p>
        <ul>
          <li>know what personal data we hold about you, and get a copy of it;</li>
          <li>have inaccurate data corrected;</li>
          <li>have your data deleted;</li>
          <li>object to how we use it, or withdraw your consent;</li>
          <li>complain about how we handle your data.</li>
        </ul>
        <p>
          You can change your name and photo, and delete listings, yourself in LendLoop. For anything else, email{' '}
          <ContactEmail />. We&apos;ll reply within 30 days. If you&apos;re not satisfied, you can complain to the
          Personal Data Protection Office of {LEGAL.country} (pdpo.go.ug).
        </p>
      </>
    ),
  },
  {
    id: 'security',
    title: 'Security',
    body: (
      <p>
        LendLoop is served only over encrypted connections (HTTPS). Sign-in is handled by Clerk. Your account and
        loan details are only shown to signed-in members who are allowed to see them; the name, category and photo of
        available tools are public, and anyone can see them (see{' '}
        <a href="#who-can-see-it">Who can see your information</a>). No system is perfectly
        secure, though: if we learn of a breach that affects you, we&apos;ll tell you and the Personal Data Protection
        Office as the law requires.
      </p>
    ),
  },
  {
    id: 'children',
    title: 'Children',
    body: (
      <p>
        LendLoop is for adults: you must be 18 or older to use it. We don&apos;t knowingly collect data from anyone
        younger; if you believe we have, email <ContactEmail /> and we&apos;ll delete it.
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: (
      <p>
        If we change this policy, we&apos;ll update the date at the top. If a change affects how we use your data in
        a significant way, we&apos;ll tell you by email or in LendLoop first. This policy goes with our{' '}
        <Link href="/terms">Terms of use</Link>.
      </p>
    ),
  },
]

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      intro={
        <p>
          LendLoop helps neighbours borrow and lend tools. This policy explains what we collect when you use it, why,
          who can see it, and the rights you have over it.
        </p>
      }
      sections={sections}
    />
  )
}
