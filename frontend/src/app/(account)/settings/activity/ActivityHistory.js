"use client";

import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { Alert, Card } from "@/components/ui/display";

const NONE = [];
const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export function ActivityHistory() {
  const { user } = useSession();
  const events = useStoredValue(api.activity.key(user.id), NONE);
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-headline-sm">Activity history</h2>
      <Alert tone="info" className="mt-3">
        Only your own account activity from this browser is listed. The events shown are provisional until a logging policy is approved.
      </Alert>
      {events.length === 0 ? (
        <p className="mt-4 text-body-md text-muted">No activity has been recorded yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {events.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 py-2.5 text-body-md">
              <span className="text-ink">{e.text}</span>
              <time dateTime={e.at} className="text-caption-md whitespace-nowrap text-muted">
                {when.format(new Date(e.at))}
              </time>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
