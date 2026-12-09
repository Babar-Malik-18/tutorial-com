import Link from "next/link";
import { Compass, MessageSquareText } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { CourseCard, CourseGrid } from "@/components/course/CourseCard";
import { ContinueLearning } from "@/components/course/ContinueLearning";
import { InDevelopment } from "@/components/ui/InDevelopment";

export const metadata = { title: "Home" };

function Section({ title, action, children }) {
  return (
    <section className="mt-10">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 className="text-headline-md">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Student home (B01): categories, hero, continue learning, trending and recommended courses (M8). */
export default function HomePage() {
  const categories = api.catalog.listCategories();
  const trending = api.catalog.listTrending(4);
  const recommended = api.catalog.listRecommended(4);

  return (
    <div className="mx-auto max-w-7xl">
      <nav aria-label="Browse by programming language" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
        <Link href="/explore" className="flex h-9 shrink-0 items-center rounded-full bg-ink px-4 text-body-md font-medium text-white">
          All
        </Link>
        {categories.map((c) => (
          <Link key={c.id} href={`/explore?category=${c.id}`} className="flex h-9 shrink-0 items-center rounded-full border border-line bg-surface px-4 text-body-md font-medium text-ink hover:bg-neutral-bg">
            {c.name}
          </Link>
        ))}
      </nav>

      <section className="mt-4 rounded-card bg-hero-gradient px-6 py-10 text-white sm:px-10 sm:py-12">
        <h1 className="max-w-2xl text-[1.75rem] leading-tight font-bold text-white sm:text-[2.5rem]">Learn Smarter. Achieve More.</h1>
        <p className="mt-3 max-w-2xl text-body-lg text-white/85">
          Verified programming courses with AskTutor AI help and smart multilingual subtitles, all in one place.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button href="/explore" variant="white" size="lg">
            <Compass className="size-5" aria-hidden="true" />
            Explore courses
          </Button>
          <Button href="/asktutor" variant="outline-light" size="lg">
            <MessageSquareText className="size-5" aria-hidden="true" />
            AskTutor AI
          </Button>
        </div>
      </section>

      <InDevelopment feature="catalogue" className="mt-4" />

      <ContinueLearning />

      <Section title="Trending now" action={<Link href="/explore?sort=relevance" className="text-body-md font-semibold text-primary hover:underline">View all</Link>}>
        <CourseGrid>
          {trending.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </CourseGrid>
      </Section>

      <Section title="Recommended for you" action={<Link href="/explore?sort=newest" className="text-body-md font-semibold text-primary hover:underline">View all</Link>}>
        <CourseGrid>
          {recommended.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </CourseGrid>
      </Section>
    </div>
  );
}
