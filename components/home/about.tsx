import { HandHelpingIcon, PackageIcon, Undo02Icon } from '@hugeicons/core-free-icons'
import Container from '@/components/common/container'
import { Icon } from '@/components/common/Icon'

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

const About = () => {
  return (
    <section id="how-it-works" className="scroll-mt-14 border-t bg-muted/30 py-16 sm:py-20">
      <Container className="sm:px-8">
        <h2 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">How it works</h2>
        <ol className="mx-auto mt-12 grid max-w-5xl gap-10 sm:grid-cols-3">
          {steps.map((step, i) => (
            <li key={step.title} className="flex flex-col items-center text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-muted">
                <Icon icon={step.icon} className="size-5" />
              </div>
              <p className="mt-4 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Step {i + 1}
              </p>
              <h3 className="mt-1 font-medium">{step.title}</h3>
              <p className="mt-2 text-sm text-pretty text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  )
}

export default About
