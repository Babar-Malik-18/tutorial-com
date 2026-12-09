import { NotificationPreferences } from "./NotificationPreferences";

export const metadata = { title: "Notification settings" };

/** Notification settings (G08): SRS M9-FE-6. */
export default function NotificationSettingsPage() {
  return <NotificationPreferences />;
}
