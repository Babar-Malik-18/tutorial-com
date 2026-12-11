"use client";

import Link from "next/link";
import { BookOpen } from "lucide-react";
import { api } from "@/lib/api";
import { useCatalog } from "@/lib/hooks";
import { Alert, EmptyState, Skeleton } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { CourseCard, CourseGrid } from "./CourseCard";
import { ContinueLearning } from "./ContinueLearning";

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

/** Home page course rows (B01): continue learning, trending and recommended (M8-FE-2, M8-FE-3, M8-FE-7). */
export function HomeCatalog() {
  const { ready, error } = useCatalog();
  const trending = api.catalog.listTrending(4);
  const recommended = api.catalog.listRecommended(4);

  if (!ready) {
    if (error) return <Alert tone="danger" className="mt-10" title="The course catalogue could not be loaded">{error} It will retry automatically.</Alert>;
    return (
      <div className="mt-10" aria-busy="true">
        <Skeleton className="h-6 w-40" />
        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((n) => <Skeleton key={n} className="aspect-video rounded-thumb" />)}
        </div>
      </div>
    );
  }
  if (trending.length === 0) {
    return (
      <>
        <ContinueLearning />
        <div className="mt-10">
          <EmptyState icon={BookOpen} title="No courses are published yet" description="Courses appear here once a Tutor submits them and an Administrator publishes them after review." action={<Button href="/explore" variant="secondary">Browse the catalogue</Button>} />
        </div>
      </>
    );
  }

  return (
    <>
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
    </>
  );
}
