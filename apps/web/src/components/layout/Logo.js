import Image from "next/image";
import Link from "next/link";

/** Original Tutorial.com logo (from the approved design assets; not redesigned). */
export function Logo({ href = "/", className = "h-12 w-auto" }) {
  return (
    <Link href={href} className="flex shrink-0 items-center rounded-control" aria-label="Tutorial.com home">
      <Image src="/brand/logo.png" alt="Tutorial.com" width={640} height={238} priority className={className} />
    </Link>
  );
}
