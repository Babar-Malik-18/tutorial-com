import Image from "next/image";
import Link from "next/link";
// A static import (not a "/brand/..." string) so the image URL also carries the base path of a sub-folder deployment.
import logoImage from "../../../public/brand/logo.png";

/** Original Tutorial.com logo (from the approved design assets; not redesigned). */
export function Logo({ href = "/", className = "h-12 w-auto" }) {
  return (
    <Link href={href} className="flex shrink-0 items-center rounded-control" aria-label="Tutorial.com home">
      <Image src={logoImage} alt="Tutorial.com" priority className={className} />
    </Link>
  );
}
