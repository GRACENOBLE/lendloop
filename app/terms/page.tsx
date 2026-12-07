import type { Metadata } from 'next'
import Link from 'next/link'
import { ContactEmail, LegalPage, type LegalSection } from '@/components/legal/LegalPage'
import { MAX_LOAN_DAYS } from '@/features/lending/dates'
import { LEGAL } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Terms of use · LendLoop',
  description: 'The rules for using LendLoop to lend and borrow tools.',
}

const sections: LegalSection[] = [
  {
    id: 'agreement',
    title: 'Agreeing to these terms',
    body: (
      <>
        <p>
          LendLoop is run by <strong>{LEGAL.operator}</strong>, based in {LEGAL.country} (&ldquo;we&rdquo;,
          &ldquo;us&rdquo;). By creating an account or using LendLoop, you agree to these terms and to our{' '}
          <Link href="/privacy">Privacy policy</Link>. If you don&apos;t agree, please don&apos;t use LendLoop.
        </p>
      </>
    ),
  },
  {
    id: 'what-lendloop-is',
    title: 'What LendLoop is, and isn’t',
    body: (
      <>
        <p>
          LendLoop is a board where neighbours list tools they&apos;re willing to lend and ask to borrow each other&apos;s.
          Each loan is an arrangement between the lender and the borrower. LendLoop is <strong>not a party</strong> to
          it: we don&apos;t own, inspect, insure, deliver or guarantee any tool, and we don&apos;t vouch for any member.
        </p>
        <p>
          A Trusted lender mark means an administrator recognises that member; it is not a guarantee or a check of
          their tools.
        </p>
      </>
    ),
  },
  {
    id: 'your-account',
    title: 'Your account',
    body: (
      <ul>
        <li>You must be 18 or older, and able to make a binding agreement.</li>
        <li>Give accurate details, and keep them up to date. One account per person.</li>
        <li>
          Keep your sign-in secure. You&apos;re responsible for what happens under your account; tell us straight away
          at <ContactEmail /> if you think someone else has used it.
        </li>
      </ul>
    ),
  },
  {
    id: 'listing-tools',
    title: 'Listing tools',
    body: (
      <>
        <p>When you list a tool, you confirm that:</p>
        <ul>
          <li>you own it, or are allowed to lend it;</li>
          <li>its description, condition and photo are accurate, including any faults;</li>
          <li>it&apos;s safe to use as intended, and legal to lend and to own where you live.</li>
        </ul>
        <p>
          Don&apos;t list weapons, anything illegal, recalled or dangerous items, or anything that needs a licence to
          use. You keep ownership of your photos and descriptions, but you let us show them on LendLoop for as long as
          they&apos;re listed.
        </p>
      </>
    ),
  },
  {
    id: 'borrowing',
    title: 'Borrowing',
    body: (
      <ul>
        <li>
          You ask for specific dates, up to {MAX_LOAN_DAYS} days per loan. The owner decides whether to lend, and
          may decline without giving a reason.
        </li>
        <li>
          Agree on pickup and return directly with the owner. Use the tool with care, only for its intended purpose,
          and return it on time, clean and in the condition you received it.
        </li>
        <li>
          If you damage or lose a tool, you&apos;re responsible to its owner. Work it out between you; we may help, but
          we aren&apos;t responsible for the outcome.
        </li>
        <li>We send a reminder when a loan is overdue. Ignoring reminders may lead to your account being suspended.</li>
      </ul>
    ),
  },
  {
    id: 'safety',
    title: 'Safety',
    body: (
      <p>
        Check a tool before you use it, follow its instructions and wear the right protective gear. Meet in safe,
        public places where you can. You use any borrowed tool at your own risk.
      </p>
    ),
  },
  {
    id: 'conduct',
    title: 'How to behave',
    body: (
      <>
        <p>Don&apos;t use LendLoop to:</p>
        <ul>
          <li>harass, threaten, deceive or defraud anyone;</li>
          <li>post false, offensive or unlawful content, or spam;</li>
          <li>collect other members&apos; information, or contact them for anything other than a loan;</li>
          <li>get around our security, overload the service, or access it with automated tools.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'moderation',
    title: 'Moderation, suspension and leaving',
    body: (
      <p>
        We may remove listings, or suspend or close accounts, that break these terms or put others at risk, usually
        after telling you why. You can stop using LendLoop at any time, and ask us to delete your account by emailing{' '}
        <ContactEmail />.
      </p>
    ),
  },
  {
    id: 'fees',
    title: 'Fees',
    body: (
      <p>
        LendLoop is free to use. If that ever changes, we&apos;ll tell you before any charge applies, and nothing
        will be charged without your agreement.
      </p>
    ),
  },
  {
    id: 'liability',
    title: 'Disclaimers and liability',
    body: (
      <>
        <p>
          LendLoop is provided &ldquo;as is&rdquo;. We work to keep it running and secure, but we can&apos;t promise it
          will always be available or error-free.
        </p>
        <p>
          As far as the law allows, we aren&apos;t liable for loss, damage or injury arising from a loan, a tool or
          dealings between members, or for indirect or consequential losses. Nothing in these terms limits liability
          that the law doesn&apos;t allow us to limit, such as for fraud.
        </p>
        <p>
          If you break these terms or the law, and that leads to a claim against us, you agree to cover our reasonable
          costs.
        </p>
      </>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: (
      <p>
        We may update these terms as LendLoop changes. We&apos;ll update the date at the top, and tell you in advance
        of significant changes. If you keep using LendLoop after a change takes effect, you accept the new terms.
      </p>
    ),
  },
  {
    id: 'law',
    title: 'Governing law',
    body: (
      <p>
        These terms are governed by the laws of {LEGAL.country}, and the courts of {LEGAL.country} decide any
        dispute about them. Before going to court, please email us so we can try to resolve it together.
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Contact',
    body: (
      <p>
        Questions about these terms: <ContactEmail />.
      </p>
    ),
  },
]

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      intro={<p>These terms set out the rules for lending and borrowing tools on LendLoop. Please read them before you start.</p>}
      sections={sections}
    />
  )
}
