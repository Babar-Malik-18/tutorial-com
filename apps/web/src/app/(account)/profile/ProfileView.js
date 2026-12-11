"use client";

import { Pencil } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useMyLearning, useStoredValue } from "@/lib/hooks";
import { Button } from "@/components/ui/Button";
import { Avatar, Badge, Card } from "@/components/ui/display";

const NO_PROFILE = { headline: "", bio: "", picture: null };
const ROLE_LABEL = { student: "Student", tutor: "Tutor", checker: "Content Checker", admin: "Administrator" };

export function ProfileView() {
  const { user } = useSession();
  const profile = useStoredValue(api.profiles.key(user.id), NO_PROFILE);
  const { enrollments } = useMyLearning(user.id);
  const categories = api.settings.get(user.id).preferences.categories;
  const enrolled = Object.keys(enrollments).length;

  return (
    <div className="mx-auto max-w-5xl">
      <Card className="flex flex-col items-center gap-5 p-6 text-center sm:flex-row sm:text-left">
        <Avatar name={user.name} size="xl" src={profile.picture} />
        <div className="flex-1">
          <h1 className="text-headline-lg">{user.name}</h1>
          {profile.headline && <p className="text-body-lg text-body">{profile.headline}</p>}
          <div className="mt-2 flex flex-wrap justify-center gap-1 sm:justify-start">
            {user.roles.map((r) => (
              <Badge key={r} tone="info">
                {ROLE_LABEL[r]}
              </Badge>
            ))}
          </div>
        </div>
        <Button href="/settings/profile" variant="secondary">
          <Pencil className="size-4" aria-hidden="true" /> Edit profile
        </Button>
      </Card>

      <Card className="mt-4 p-6">
        <h2 className="text-headline-sm">About</h2>
        <p className="mt-2 text-body-md text-body">{profile.bio || "You haven't added a bio yet. Use Edit profile to tell others about yourself."}</p>
        <dl className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <dt className="text-caption-md text-muted">Email</dt>
            <dd className="text-body-md text-ink">{user.email}</dd>
          </div>
          <div>
            <dt className="text-caption-md text-muted">Enrolled courses</dt>
            <dd className="text-body-md text-ink">{enrolled}</dd>
          </div>
          <div>
            <dt className="text-caption-md text-muted">Interested in</dt>
            <dd className="text-body-md text-ink">{categories.length ? categories.map((id) => api.catalog.getCategory(id)?.name).join(", ") : "Not set"}</dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
