"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Trophy } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { formatCount, formatPrice } from "@/lib/format";
import { Alert, Badge, EmptyState, PageHeader, Skeleton } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/interactive";
import { StarRating, CourseReviewsModal } from "@/components/course/Rating";

const TABS = [
  { id: "courses", label: "Courses" },
  { id: "tutors", label: "Tutors" },
];

const medal = (rank) => (rank <= 3 ? <Badge tone={["", "caution", "neutral", "warning"][rank]}>#{rank}</Badge> : <span className="text-muted">#{rank}</span>);

/**
 * Rankings for the Admin (owner's request, 2026-12-13): courses and Tutors ordered by a weighted rating, so a course with
 * three 5-star ratings doesn't beat one with two hundred 4.8s. Score = v/(v+m)·R + m/(v+m)·C (the IMDb formula), where
 * R is the average, v the number of ratings, m the minimum votes and C the mean over all rated courses.
 */
export function RankingsBoard() {
  const { user } = useSession();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState("courses");
  const [ratingsFor, setRatingsFor] = useState(null);

  useEffect(() => {
    let live = true;
    api.rankings.list(user).then(
      (d) => live && setData(d),
      (e) => live && setError(e.message || "Rankings could not be loaded."),
    );
    return () => {
      live = false;
    };
  }, [user]);

  const courseColumns = [
    { key: "rank", header: "Rank", render: (c) => medal(c.rank) },
    {
      key: "title",
      header: "Course",
      render: (c) => (
        <div className="min-w-48">
          <Link href={`/courses/${c.id}`} className="font-medium text-ink hover:underline">
            {c.title}
          </Link>
          <p className="text-caption-md text-muted">
            {c.tutorName || "A Tutor"} · {c.priceMinor ? formatPrice(c.priceMinor) : "Free"}
          </p>
        </div>
      ),
    },
    { key: "rating", header: "Rating", render: (c) => <StarRating rating={{ average: c.average, count: c.ratings }} size="sm" /> },
    { key: "score", header: "Score", render: (c) => (c.ratings ? c.score.toFixed(2) : "–") },
    { key: "learners", header: "Learners", render: (c) => formatCount(c.learners) },
    { key: "views", header: "Views", render: (c) => formatCount(c.views) },
    {
      key: "action",
      header: <span className="sr-only">Actions</span>,
      render: (c) => (
        <Button size="sm" variant="ghost" onClick={() => setRatingsFor(c.id)} aria-label={`Ratings and comments for ${c.title}`}>
          Comments
        </Button>
      ),
    },
  ];
  const tutorColumns = [
    { key: "rank", header: "Rank", render: (t) => medal(t.rank) },
    {
      key: "name",
      header: "Tutor",
      render: (t) => (
        <div className="min-w-40">
          <p className="font-medium text-ink">{t.name || "A Tutor"}</p>
          {t.best && <p className="text-caption-md text-muted">Best: {t.best}</p>}
        </div>
      ),
    },
    { key: "rating", header: "Rating", render: (t) => <StarRating rating={{ average: t.average, count: t.ratings }} size="sm" /> },
    { key: "score", header: "Score", render: (t) => (t.ratings ? t.score.toFixed(2) : "–") },
    { key: "courses", header: "Courses", render: (t) => t.courses },
    { key: "learners", header: "Learners", render: (t) => formatCount(t.learners) },
    { key: "views", header: "Views", render: (t) => formatCount(t.views) },
  ];

  const rows = tab === "courses" ? data?.courses : data?.tutors;
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Rankings"
        description={`Courses and Tutors ranked by rating. The score weighs each average by how many learners rated it (at least ${data?.minVotes ?? 5} ratings count fully), so a few ratings can't beat many. Ties go to more ratings, then more learners.`}
      />
      {error && (
        <Alert tone="danger" className="mb-4">
          {error}
        </Alert>
      )}
      <Tabs label="Ranking" value={tab} onChange={setTab} tabs={TABS.map((t) => ({ ...t, count: data ? data[t.id].length : undefined }))} className="mb-4" />
      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {!data && !error ? (
          <Skeleton className="h-64 w-full rounded-card" />
        ) : rows?.length === 0 ? (
          <EmptyState icon={Trophy} title="Nothing to rank yet" description="Rankings appear once courses are published and learners rate them." />
        ) : (
          rows && <DataTable caption={tab === "courses" ? "Course rankings" : "Tutor rankings"} rows={rows} columns={tab === "courses" ? courseColumns : tutorColumns} pageSize={20} />
        )}
      </div>
      {data && <p className="mt-3 text-caption-md text-muted">Average rating across all rated courses: {data.mean ? data.mean.toFixed(2) : "–"}.</p>}
      <CourseReviewsModal key={ratingsFor ?? "none"} courseId={ratingsFor} actor={user} onClose={() => setRatingsFor(null)} />
    </div>
  );
}
