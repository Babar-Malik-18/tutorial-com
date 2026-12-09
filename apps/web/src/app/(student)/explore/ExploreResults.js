"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { PlayCircle, SearchX } from "lucide-react";
import { api } from "@/lib/api";
import { useSubmissions } from "@/lib/hooks";
import { pluralize } from "@/lib/format";
import { Chip } from "@/components/ui/interactive";
import { SelectField } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/display";
import { CourseCard, CourseGrid } from "@/components/course/CourseCard";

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
  const results = api.catalog.listCourses(filters);
  const needle = filters.q.trim().toLowerCase();
  // Published standalone videos from the review workflow (M3-FE-1, M4-FE-1), filtered by the same keyword and language.
  const videos = useSubmissions().filter(
    (s) => s.type === "Video" && s.status === "Published" && (!filters.category || s.categoryId === filters.category) && (!needle || `${s.title} ${s.description}`.toLowerCase().includes(needle)),
  );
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
        {pluralize(results.length, "course")} found
        {filters.q && (
          <>
            {" "}
            for <span className="font-semibold text-ink">“{filters.q}”</span>
          </>
        )}
      </p>

      {results.length > 0 ? (
        <CourseGrid>
          {results.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </CourseGrid>
      ) : (
        <EmptyState
          icon={SearchX}
          title="No courses match your search"
          description="Try different keywords, choose another programming language, or clear the filters."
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
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((v) => (
              <li key={v.id}>
                <Link href={`/videos/${v.id}`} className="flex h-full items-start gap-3 rounded-card border border-line bg-surface p-4 hover:border-primary">
                  <PlayCircle className="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    <span className="block font-semibold text-ink">{v.title}</span>
                    <span className="mt-0.5 line-clamp-2 block text-body-md text-muted">{v.description}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
