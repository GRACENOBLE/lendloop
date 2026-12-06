import { HandHelpingIcon, PackageIcon, Undo02Icon } from '@hugeicons/core-free-icons'
import type { ReactNode } from 'react'
import { Icon } from '@/components/common/Icon'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'

const steps = [
  {
    icon: PackageIcon,
    title: 'List a tool',
    body: 'Add the drill, ladder or tent that sits in your garage most of the year. It takes a minute.',
  },
  {
    icon: HandHelpingIcon,
    title: 'Request to borrow',
    body: 'Find what you need, pick your dates, and the owner approves or declines.',
  },
  {
    icon: Undo02Icon,
    title: 'Return it',
    body: 'Bring it back when you are done. The owner marks it returned and it is free for the next neighbor.',
  },
]

/** "How it works" in a dialog, opened by `children` (a single focusable element). */
const HowItWorks = ({ children }: { children: ReactNode }) => {
  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="gap-6 p-6 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">How it works</DialogTitle>
          <DialogDescription>Borrow from your neighbors, or lend to them, in three steps.</DialogDescription>
        </DialogHeader>
        <ol className="grid gap-5">
          {steps.map((step, i) => (
            <li key={step.title} className="flex gap-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
                <Icon icon={step.icon} className="size-5" />
              </div>
              <div>
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Step {i + 1}</p>
                <h3 className="mt-0.5 font-medium">{step.title}</h3>
                <p className="mt-1 text-sm text-pretty text-muted-foreground">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  )
}

export default HowItWorks
