import { UsersList } from "./UsersList";

export const metadata = { title: "Users" };

/** Admin users list, read-only (K05, K06, M1-FE-4). Tutor applications are reviewed on the dashboard. */
export default function AdminUsersPage() {
  return <UsersList />;
}
