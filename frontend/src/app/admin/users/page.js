import { Suspense } from "react";
import { Skeleton } from "@/components/ui/display";
import { UsersList } from "./UsersList";

export const metadata = { title: "Users" };

/** Admin users (K05–K07, M1-FE-4). `?open=<user or tutor id>` opens that account. */
export default function AdminUsersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-card" />}>
      <UsersList />
    </Suspense>
  );
}
