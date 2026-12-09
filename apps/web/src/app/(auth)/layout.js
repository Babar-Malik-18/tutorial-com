import { CheckCircle2 } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { DemoBanner } from "@/components/layout/DemoBanner";

const points = ["Verified programming courses", "AskTutor AI explanations while you watch", "Smart subtitles in multiple languages", "Progress tracking across every course"];

/** Auth shell (A01–A08): gradient panel plus a form card. */
export default function AuthLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col">
      <DemoBanner />
      <div className="grid flex-1 lg:grid-cols-[45fr_55fr]">
        <aside className="hidden flex-col justify-between bg-hero-gradient p-12 text-white lg:flex">
          <div className="w-fit rounded-control bg-white px-3 py-2">
            <Logo className="h-9 w-auto" />
          </div>
          <div>
            <h2 className="text-[2.5rem] leading-tight font-bold text-white">Learn Smarter. Achieve More.</h2>
            <ul className="mt-6 flex flex-col gap-3 text-body-lg text-white/90">
              {points.map((p) => (
                <li key={p} className="flex items-center gap-3">
                  <CheckCircle2 className="size-5 text-white" aria-hidden="true" />
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-caption-md text-white/60">Tutorial.com: Final Year Project, Air University</p>
        </aside>
        <main id="main" className="flex items-center justify-center px-4 py-10">
          <div className="w-full max-w-[420px]">
            <div className="mb-8 flex justify-center lg:hidden">
              <Logo className="h-10 w-auto" />
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
