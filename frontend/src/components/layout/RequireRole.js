"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BarChart3, Clock, GraduationCap, ShieldAlert, Upload, Wallet } from "lucide-react";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { useSession, homePathFor } from "@/lib/session/SessionProvider";
import { Button } from "@/components/ui/Button";
import { Card, EmptyState, Skeleton } from "@/components/ui/display";

const NO_APPLICATIONS = [];
const PERKS = [
  { icon: Upload, title: "Publish videos and courses", text: "Upload lessons with subtitles and notes, reviewed for quality before they go live." },
  { icon: BarChart3, title: "See how learners engage", text: "Views per day, watch time, enrollments and AskTutor questions on your content." },
  { icon: Wallet, title: "Earn from your courses", text: "Get a share of every paid enrollment once you reach the monetization threshold." },
];

/** What a signed-in Student sees in the Tutor Studio: why it is closed to them and how to get in (M1-FE-4, D4). */
function TutorOnly({ user }) {
  const applications = useStoredValue(api.tutorApplications.key, NO_APPLICATIONS);
  const mine = applications.find((a) => a.userId === user.id && a.status === "Pending");
  return (
    <div className="mx-auto max-w-4xl py-6">
      <Card className="p-6 text-center sm:p-10">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary">
          {mine ? <Clock className="size-7" aria-hidden="true" /> : <GraduationCap className="size-7" aria-hidden="true" />}
        </span>
        <h1 className="mt-4 text-headline-md">{mine ? "Your Tutor application is being reviewed" : "The Tutor Studio is for tutors"}</h1>
        <p className="mx-auto mt-2 max-w-xl text-body-lg text-muted">
          {mine
            ? "An administrator is reviewing your application. You will get a notification as soon as there is a decision, and the studio opens automatically once you are approved."
            : "You need to be an approved tutor to upload content or open the studio. Tell us what you teach. An administrator reviews every application."}
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          {mine ? <Button href="/become-tutor">View my application</Button> : <Button href="/become-tutor">Apply to become a tutor</Button>}
          <Button href="/" variant="secondary">
            Back to learning
          </Button>
        </div>
      </Card>
      <ul className="mt-6 grid gap-4 sm:grid-cols-3">
        {PERKS.map(({ icon: Icon, title, text }) => (
          <li key={title}>
            <Card className="h-full p-5">
              <Icon className="size-6 text-primary" aria-hidden="true" />
              <p className="mt-3 font-semibold text-ink">{title}</p>
              <p className="mt-1 text-body-md text-muted">{text}</p>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * UX-level route guard (SRS M1-FE-4). The API enforces the real access
 * control (M9-FE-4, NFR-13). Guests go to sign-in; other roles see
 * "access denied".
 */
export function RequireRole({ roles, children }) {
  const { ready, user, hasRole } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (ready && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [ready, user, router, pathname]);

  if (!ready || !user) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!roles.some((role) => hasRole(role))) {
    if (roles.includes("tutor") && hasRole("student")) return <TutorOnly user={user} />;
    return (
      <EmptyState
        icon={ShieldAlert}
        title="You don't have access to this area"
        description="This section is available to a different role. Use the navigation to return to your area."
        action={<Button href={homePathFor(user)}>Go to my home page</Button>}
      />
    );
  }

  return children;
}
