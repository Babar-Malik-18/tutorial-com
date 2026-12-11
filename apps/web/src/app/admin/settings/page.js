import { SystemSettings } from "./SystemSettings";

export const metadata = { title: "System settings" };

/** System settings (K12): monetization policy (Table 2.1, D18), supported categories and languages (CON-11, D8). */
export default function AdminSettingsPage() {
  return <SystemSettings />;
}
