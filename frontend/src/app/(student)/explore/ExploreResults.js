"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SearchX, SlidersHorizontal, X } from "lucide-react";
import { api } from "@/lib/api";
import { useCatalogSearch, useSubmissions, useTutorSearch } from "@/lib/hooks";
import { pluralize } from "@/lib/format";
import { SEARCH_MAX, searchText } from "@/lib/search";
import { Chip } from "@/components/ui/interactive";
import { Button } from "@/components/ui/Button";
import { Alert, EmptyState, Skeleton } from "@/components/ui/display";
import { CourseCard, CourseGrid } from "@/components/course/CourseCard";
import { VideoCard } from "@/components/course/VideoCard";
import { TutorCard } from "@/components/tutor/TutorCard";

/**
 * Search filters like YouTube's (owner's request, 2026-12-13): upload date, type, length, price, level and sort, in a
 * "Filters" panel. Each choice is in the URL, so a filtered search can be shared or bookmarked.
 */
const FILTER_GROUPS = [
  {
    key: "uploaded",
    title: "Upload date",
    options: [
      { value: "hour", label: "Last hour" },
      { value: "today", label: "Today" },
      { value: "week", label: "This week" },
      { value: "month", label: "This month" },
      { value: "year", label: "This year" },
    ],
  },
  {
    key: "type",
    title: "Type",
    options: [
      { value: "course", label: "Courses" },
      { value: "video", label: "Videos" },
      { value: "tutor", label: "Tutors" },
    ],
  },
  {
    key: "duration",
    title: "Duration",
    options: [
      { value: "short", label: "Under 4 minutes" },
      { value: "medium", label: "4–20 minutes" },
      { value: "long", label: "Over 20 minutes" },
    ],
  },
  {
    key: "price",
    title: "Price",
    options: [
      { value: "free", label: "Free" },
      { value: "paid", label: "Paid" },
    ],
  },
  {
    key: "level",
    title: "Level",
    options: [
      { value: "Beginner", label: "Beginner" },
      { value: "Intermediate", label: "Intermediate" },
      { value: "Advanced", label: "Advanced" },
    ],
  },
  {
    key: "sort",
    title: "Sort by",
    options: [
      { value: "relevance", label: "Relevance" },
      { value: "newest", label: "Upload date" },
      { value: "most-viewed", label: "View count" },
      { value: "rating", label: "Rating" },
    ],
  },
];
const labelOf = (key, value) => FILTER_GROUPS.find((g) => g.key === key)?.options.find((o) => o.value === value)?.label ?? value;

export function ExploreResults() {
  const router = useRouter();
  const params = useSearchParams();
  const filters = {
    q: searchText(params.get("q")),
    category: params.get("category") ?? "",
    price: params.get("price") ?? "",
    level: params.get("level") ?? "",
    sort: params.get("sort") ?? "relevance",
    uploaded: params.get("uploaded") ?? "",
    duration: params.get("duration") ?? "",
  };
  const type = params.get("type") ?? "";
  const [panelOpen, setPanelOpen] = useState(false);
  // Demo catalog only: published standalone videos from the browser-local review workflow. With the real API both
  // courses and videos come from the server-side search (M8-FE-1).
  const submissions = useSubmissions();
  const fixtureVideos = useMemo(() => submissions.filter((s) => s.type === "Video" && s.status === "Published"), [submissions]);
  const search = useCatalogSearch(filters, { type, fixtureVideos });
  const tutorSearch = useTutorSearch(filters.q);
  // "Type" narrows what is shown; courses only have price and level.
  const showCourses = !type || type === "course";
  const showVideos = (!type || type === "video") && !filters.price && !filters.level;
  const showTutors = !type || type === "tutor";
  const results = showCourses ? search.courses : [];
  const videos = showVideos ? search.videos : [];
  // Among mixed results only the Tutors whose name matches: "python" is a search for lessons, not for everyone who teaches it.
  const tutors = !showTutors ? [] : type === "tutor" ? tutorSearch.tutors : tutorSearch.tutors.filter((t) => t.match !== "language");
  const loading = type === "tutor" ? tutorSearch.loading : search.loading;
  const error = type === "tutor" ? tutorSearch.error : search.error;
  const { more, correctedTo } = search;
  const total = { course: showCourses ? search.total : 0, video: showVideos ? search.videoTotal : 0, tutor: tutors.length };
  const parts = Object.entries(total).filter(([, n]) => n > 0).map(([word, n]) => pluralize(n, word));
  const empty = !loading && !error && parts.length === 0 && !(type === "tutor" && !filters.q);
  const summary = loading ? "Searching…" : error ? "" : type === "tutor" && !filters.q ? "Type a name or a programming language to find a tutor." : parts.length ? `${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]} found` : "Nothing found";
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

  const active = FILTER_GROUPS.filter((g) => (g.key === "type" ? type : g.key === "sort" ? filters.sort !== "relevance" : filters[g.key])).map((g) => ({ key: g.key, label: labelOf(g.key, g.key === "type" ? type : filters[g.key]) }));
  const hasFilters = filters.q || filters.category || active.length > 0;
  const valueOf = (key) => (key === "type" ? type : key === "sort" ? filters.sort : filters[key]);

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
          maxLength={SEARCH_MAX}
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

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => setPanelOpen((o) => !o)} aria-expanded={panelOpen} aria-controls="explore-filters">
          <SlidersHorizontal className="size-4" aria-hidden="true" /> Filters{active.length ? ` (${active.length})` : ""}
        </Button>
        {active.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => update({ [f.key]: "" })}
            className="inline-flex items-center gap-1 rounded-full bg-neutral-bg px-3 py-1 text-caption-md font-medium text-ink hover:bg-line"
            aria-label={`Remove filter: ${f.label}`}
          >
            {f.label} <X className="size-3.5" aria-hidden="true" />
          </button>
        ))}
        {active.length > 1 && (
          <button type="button" className="text-caption-md font-semibold text-primary hover:underline" onClick={() => update(Object.fromEntries(FILTER_GROUPS.map((g) => [g.key, ""])))}>
            Clear filters
          </button>
        )}
      </div>
      {panelOpen && (
        <div id="explore-filters" role="region" aria-label="Search filters" className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4 rounded-card border border-line bg-surface p-4 sm:grid-cols-3 lg:grid-cols-6">
          {FILTER_GROUPS.map((g) => (
            <div key={g.key} role="group" aria-labelledby={`filter-${g.key}`}>
              <h3 id={`filter-${g.key}`} className="mb-2 border-b border-line pb-2 text-caption-md font-semibold tracking-wide text-muted uppercase">
                {g.title}
              </h3>
              <ul className="flex flex-col gap-1">
                {g.options.map((o) => {
                  const on = valueOf(g.key) === o.value;
                  return (
                    <li key={o.value}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => update({ [g.key]: on || (g.key === "sort" && o.value === "relevance") ? "" : o.value })}
                        className={`flex w-full items-center justify-between gap-1 rounded-control px-1.5 py-1 text-left text-body-md ${on ? "font-semibold text-ink" : "text-body hover:text-ink"}`}
                      >
                        {o.label}
                        {on && <X className="size-3.5 shrink-0" aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}

      <p className="mt-6 mb-4 text-body-md text-muted" aria-live="polite">
        {summary}
        {filters.q && !loading && !error && (
          <>
            {" "}
            for <span className="font-semibold text-ink">“{(!empty && correctedTo) || filters.q}”</span>
            {!empty && correctedTo && <>. Nothing matches “{filters.q}”, so the spelling was corrected.</>}
          </>
        )}
      </p>

      {error ? (
        <Alert tone="danger" title="The search could not be completed">
          {error} Please try again in a moment.
        </Alert>
      ) : loading && results.length + videos.length + tutors.length === 0 ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">
          {[0, 1, 2, 3].map((n) => (
            <Skeleton key={n} className="aspect-video rounded-thumb" />
          ))}
        </div>
      ) : (
        empty && (
          <EmptyState
            icon={SearchX}
            title={hasFilters ? `No ${{ course: "courses", video: "videos", tutor: "tutors" }[type] ?? "results"} match your search` : "No courses are published yet"}
            description={hasFilters ? "Try different keywords, choose another programming language, or clear the filters." : "Courses appear here once a Tutor submits them and an Administrator publishes them after review."}
            action={
              hasFilters && (
                <Button variant="secondary" onClick={() => router.replace("/explore")}>
                  Clear all filters
                </Button>
              )
            }
          />
        )
      )}

      {tutors.length > 0 && (
        <section aria-labelledby="explore-tutors" className="mb-8">
          <h2 id="explore-tutors" className="mb-4 text-headline-md">
            Tutors
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {tutors.slice(0, type === "tutor" ? 30 : 6).map((tutor) => (
              <TutorCard key={tutor.id} tutor={tutor} />
            ))}
          </div>
        </section>
      )}

      {results.length > 0 && (
        <section aria-labelledby="explore-courses">
          <h2 id="explore-courses" className={videos.length || tutors.length ? "mb-4 text-headline-md" : "sr-only"}>
            Courses
          </h2>
          <CourseGrid>
            {results.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </CourseGrid>
          {more && (
            <div className="mt-8 text-center">
              <Button variant="secondary" onClick={more}>
                Show more courses
              </Button>
            </div>
          )}
        </section>
      )}

      {videos.length > 0 && (
        <section aria-labelledby="explore-videos" className={results.length ? "mt-10" : undefined}>
          <h2 id="explore-videos" className="mb-4 text-headline-md">
            Videos
          </h2>
          <CourseGrid>
            {videos.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </CourseGrid>
          {type === "video"
            ? more && (
                <div className="mt-8 text-center">
                  <Button variant="secondary" onClick={more}>
                    Show more videos
                  </Button>
                </div>
              )
            : search.videoTotal > videos.length && (
                <div className="mt-8 text-center">
                  <Button variant="secondary" onClick={() => update({ type: "video" })}>
                    See all {search.videoTotal} videos
                  </Button>
                </div>
              )}
        </section>
      )}
    </div>
  );
}
