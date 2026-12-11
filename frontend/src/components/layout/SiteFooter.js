import Link from "next/link";

/** Site footer: legal pages and project credit, on every page that uses the app shell. */
export function SiteFooter() {
  return (
    <footer className="mx-auto mt-12 w-full max-w-7xl border-t border-line pt-5 pb-1 text-caption-md text-muted">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p>© 2026 Tutorial.com · A Final Year Project, BS Software Engineering, Air University</p>
        <nav aria-label="Legal" className="flex gap-4">
          <Link href="/terms" className="hover:text-ink hover:underline">
            Terms of use
          </Link>
          <Link href="/privacy" className="hover:text-ink hover:underline">
            Privacy
          </Link>
        </nav>
      </div>
    </footer>
  );
}
