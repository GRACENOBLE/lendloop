import { Suspense } from "react";
import Container from "@/components/common/container";
import About from "@/components/home/about";
import Hero from "@/components/home/hero";
import QuickLinks from "@/components/home/quick-links";
import Footer from "@/components/layout/footer";
import Header from "@/components/layout/header";
import { PublicToolFeed } from "@/features/lending/components/PublicToolFeed";
import { ToolGridSkeleton } from "@/features/lending/components/ToolGrid";

const page = () => {
  return (
    <div className="flex flex-1 flex-col">
      <Header />
      <main className="flex-1">
        <Hero />
        <Container className="py-8 sm:px-8 sm:py-10">
          {/* PublicToolFeed reads ?category= and ?q= from the URL. */}
          <Suspense fallback={<ToolGridSkeleton dense />}>
            <PublicToolFeed intro={<QuickLinks />} />
          </Suspense>
        </Container>
        <About />
      </main>
      <Footer />
    </div>
  );
};

export default page;
