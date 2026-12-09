import { SettingsNav } from "./SettingsNav";

export default function SettingsLayout({ children }) {
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-headline-lg">Settings</h1>
      <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-[220px_minmax(0,1fr)]">
        <SettingsNav />
        <div>{children}</div>
      </div>
    </div>
  );
}
