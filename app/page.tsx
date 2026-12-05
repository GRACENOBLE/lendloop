import Container from "@/components/common/container";
import About from "@/components/home/about";
import Hero from "@/components/home/hero";
import Footer from "@/components/layout/footer";
import Header from "@/components/layout/header";
import { PublicToolFeed } from "@/features/lending/components/PublicToolFeed";

const page = () => {
  return (
    <div className="flex flex-1 flex-col">
      <Header />
      <main className="flex-1">
        <Hero />
        <section id="available" className="scroll-mt-14 border-y bg-muted/30 py-16 sm:py-20">
          <Container className="space-y-8 sm:px-8">
            <div className="space-y-1">
              <h2 className="text-2xl font-semibold tracking-tight">Available near you</h2>
              <p className="text-muted-foreground">
                What your neighbors are happy to lend. Sign in to see the details and ask to borrow.
              </p>
            </div>
            <PublicToolFeed />
          </Container>
        </section>
        <About />
      </main>
      <Footer />
    </div>
  );
};

export default page;
