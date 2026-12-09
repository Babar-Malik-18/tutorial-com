"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { useSession, homePathFor } from "@/lib/session/SessionProvider";
import { Button } from "@/components/ui/Button";
import { EmptyState, Skeleton } from "@/components/ui/display";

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
