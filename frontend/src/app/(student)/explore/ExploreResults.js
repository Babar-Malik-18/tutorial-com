"use client";

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SearchX } from "lucide-react";
import { api } from "@/lib/api";
import { useCatalogSearch, useSubmissions, useTutorSearch } from "@/lib/hooks";
import { pluralize } from "@/lib/format";
import { Chip } from "@/components/ui/interactive";
import { SelectField } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Alert, EmptyState, Skeleton } from "@/components/ui/display";
import { CourseCard, CourseGrid } from "@/components/course/CourseCard";
import { VideoCard } from "@/components/course/VideoCard";
import { TutorCard } from "@/components/tutor/TutorCard";

const SORT_OPTIONS = [
  { value: "relevance", label: "Most relevant" },
  { value: "most-viewed", label: "Most viewed" },
  { value: "newest", label: "Newest" },
];
const PRICE_OPTIONS = [
  { value: "", label: "Any price" },
  { value: "free", label: "Free" },
  { value: "paid", label: "Paid" },
];
const LEVEL_OPTIONS = [
  { value: "", label: "Any level" },
  { value: "Beginner", label: "Beginner" },
  { value: "Intermediate", label: "Intermediate" },
  { value: "Advanced", label: "Advanced" },
];

export function ExploreResults() {
  const router = useRouter();
  const params = useSearchParams();
  const filters = {
    q: params.get("q") ?? "",
    category: params.get("category") ?? "",
    price: params.get("price") ?? "",
    level: params.get("level") ?? "",
    sort: params.get("sort") ?? "relevance",
  };
  const needle = filters.q.trim().toLowerCase();
  // Demo catalog only: published standalone videos from the browser-local review workflow. With the real API both
  // courses and videos come from the server-side search (M8-FE-1).
  const submissions = useSubmissions();
  const fixtureVideos = useMemo(
    () => submissions.filter((s) => s.type === "Video" && s.status === "Published" && (!filters.category || s.categoryId === filters.category) && (!needle || `${s.title} ${s.description}`.toLowerCase().includes(needle))),
    [submissions, filters.category, needle],
  );
  const { courses: results, videos, total, loading, error, more } = useCatalogSearch(filters, { fixtureVideos });
  const { tutors } = useTutorSearch(filters.q);
  const categories = api.catalog.listCategories();

  const update = (changes) => {
    const next = new URLSearchParams(params.toString());
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    router.replace(`/explore${next.size ? `?${next}` : ""}`, { scroll: false });
  };

  const onSearch = (event) => {
    event.preventDefault();
    update({ q: new FormData(event.currentTarget).get("q")?.toString().trim() });
  };

  const hasFilters = filters.q || filters.category || filters.price || filters.level;

  return (
    <div className="mt-6">
      <form role="search" onSubmit={onSearch} className="flex gap-2" key={filters.q}>
        <label htmlFor="explore-q" className="sr-only">
          Search by keyword
        </label>
        <input
          id="explore-q"
          name="q"
          type="search"
          defaultValue={filters.q}
          placeholder="Search by course title, topic or tutor"
          className="h-10 flex-1 rounded-control border border-line bg-surface px-3 text-body-md text-ink placeholder:text-subtle focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
        />
        <Button type="submit">Search</Button>
      </form>

      <div className="mt-4 -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Programming language">
        <Chip selected={!filters.category} onClick={() => update({ category: "" })}>
          All
        </Chip>
        {categories.map((c) => (
          <Chip key={c.id} selected={filters.category === c.id} onClick={() => update({ category: filters.category === c.id ? "" : c.id })}>
            {c.name}
          </Chip>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:max-w-2xl">
        <SelectField label="Price" value={filters.price} onChange={(e) => update({ price: e.target.value })} options={PRICE_OPTIONS} />
        <SelectField label="Level" value={filters.level} onChange={(e) => update({ level: e.target.value })} options={LEVEL_OPTIONS} />
        <SelectField label="Sort by" value={filters.sort} onChange={(e) => update({ sort: e.target.value === "relevance" ? "" : e.target.value })} options={SORT_OPTIONS} />
      </div>

      <p className="mt-6 mb-4 text-body-md text-muted" aria-live="polite">
        {loading ? "Searching…" : `${pluralize(total, "course")} found`}
        {filters.q && (
          <>
            {" "}
            for <span className="font-semibold text-ink">“{filters.q}”</span>
          </>
        )}
      </p>

      {tutors.length > 0 && (
        <section aria-labelledby="explore-tutors" className="mb-8">
          <h2 id="explore-tutors" className="mb-4 text-headline-md">
            Tutors
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {tutors.slice(0, 6).map((tutor) => (
              <TutorCard key={tutor.id} tutor={tutor} />
            ))}
          </div>
        </section>
      )}

      {error ? (
        <Alert tone="danger" title="The search could not be completed">{error} Check that the server is running, then try again.</Alert>
      ) : loading && results.length === 0 ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">
          {[0, 1, 2, 3].map((n) => <Skeleton key={n} className="aspect-video rounded-thumb" />)}
        </div>
      ) : results.length > 0 ? (
        <>
          <h2 className="sr-only">Courses</h2>
          <CourseGrid>
            {results.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </CourseGrid>
          {more && (
            <div className="mt-8 text-center">
              <Button variant="secondary" onClick={more}>Show more courses</Button>
            </div>
          )}
        </>
      ) : (
        <EmptyState
          icon={SearchX}
          title={hasFilters ? "No courses match your search" : "No courses are published yet"}
          description={hasFilters ? "Try different keywords, choose another programming language, or clear the filters." : "Courses appear here once a Tutor submits them and an Administrator publishes them after review."}
          action={
            hasFilters && (
              <Button variant="secondary" onClick={() => router.replace("/explore")}>
                Clear all filters
              </Button>
            )
          }
        />
      )}

      {videos.length > 0 && (
        <section aria-labelledby="explore-videos" className="mt-10">
          <h2 id="explore-videos" className="mb-4 text-headline-md">
            Videos
          </h2>
          <CourseGrid>
            {videos.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </CourseGrid>
        </section>
      )}
    </div>
  );
}
