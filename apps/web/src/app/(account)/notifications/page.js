import { NotificationsList } from "./NotificationsList";

export const metadata = { title: "Notifications" };

/** Notifications (F05): SRS M9-FE-3, M3-FE-7. */
export default function NotificationsPage() {
  return <NotificationsList />;
}
