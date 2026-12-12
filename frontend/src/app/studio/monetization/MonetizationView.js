"use client";

import { useEffect, useState } from "react";
import { Banknote, CheckCircle2, CircleDollarSign, Eye, Info, Percent, Rocket, Upload, Wallet } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useCatalog, usePolicy } from "@/lib/hooks";
import { formatCount, formatPrice } from "@/lib/format";
import { Alert, Badge, Card, PageHeader, ProgressBar } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";

const money = (minor) => (minor ? formatPrice(minor) : "$0.00");

const STEPS = [
  { icon: Upload, title: "Publish", text: "Upload videos and courses. Each one is reviewed before it goes live." },
  { icon: Eye, title: "Grow your audience", text: "Views on your published content count toward the threshold." },
  { icon: CircleDollarSign, title: "Earn", text: "Once eligible, you receive your share of every paid enrollment in your courses." },
  { icon: Banknote, title: "Withdraw", text: "Request a withdrawal when your balance reaches the minimum." },
];

/** Monetization overview (I01, M10-FE-5): the terms that apply to the Tutor and how close they are to eligibility. */
export function MonetizationView() {
  const { user } = useSession();
  const policy = usePolicy();
  const catalogVersion = useCatalog();
  const [stats, setStats] = useState({ state: "loading", views: 0 });
  useEffect(() => {
    let live = true;
    api.analytics
      .tutor(user.tutorId)
      .then((data) => live && setStats({ state: "ready", views: data?.totals?.views ?? 0 }))
      .catch(() => live && setStats({ state: "error", views: 0 }));
    return () => {
      live = false;
    };
  }, [user.tutorId, catalogVersion]);

  const ready = stats.state === "ready";
  const eligible = ready && stats.views >= policy.thresholdViews;
  const remaining = Math.max(0, policy.thresholdViews - stats.views);
  const pct = ready ? (Math.min(stats.views, policy.thresholdViews) / policy.thresholdViews) * 100 : 0;
  const share = policy.tutorShareBp / 100;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Monetization"
        description="How you earn on Tutorial.com and where you stand today."
        actions={
          <>
            <Button href="/studio/earnings" variant="secondary">
              <Wallet className="size-4" aria-hidden="true" /> Earnings
            </Button>
            <Button href="/studio/withdrawals">
              <Banknote className="size-4" aria-hidden="true" /> Withdrawals
            </Button>
          </>
        }
      />

      {api.payments.available === false && (
        <Alert tone="info" title="Card payments are not switched on yet" className="mb-6">
          Paid courses can&apos;t be bought until a payment provider is connected, so no earnings build up yet. Your eligibility and the terms below already apply.
        </Alert>
      )}

      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <span className={`flex size-12 shrink-0 items-center justify-center rounded-full ${eligible ? "bg-success-bg text-success-fg" : "bg-primary-soft text-primary"}`}>
              {eligible ? <CheckCircle2 className="size-6" aria-hidden="true" /> : <Rocket className="size-6" aria-hidden="true" />}
            </span>
            <div>
              <h2 className="text-headline-sm">
                {!ready ? "Checking your eligibility…" : eligible ? "You are eligible to earn" : "Working toward monetization"}{" "}
                {ready && <Badge tone={eligible ? "success" : "info"}>{eligible ? "Eligible" : "Not yet eligible"}</Badge>}
              </h2>
              <p className="mt-1 text-body-md text-muted">
                {stats.state === "error"
                  ? "Your views could not be loaded right now. Please try again later."
                  : !ready
                    ? "Loading your views."
                    : eligible
                      ? `You earn ${share}% of every paid enrollment in your courses.`
                      : `${formatCount(remaining)} more ${remaining === 1 ? "view" : "views"} to unlock earnings.`}
              </p>
            </div>
          </div>
          <p className="text-body-md text-muted sm:text-right">
            <span className="text-headline-sm text-ink">{ready ? formatCount(Math.min(stats.views, policy.thresholdViews)) : "…"}</span> / {formatCount(policy.thresholdViews)} views
          </p>
        </div>
        <ProgressBar className="mt-5" value={pct} label="Progress to monetization" />
      </Card>

      <h2 className="mt-8 mb-3 text-headline-sm">Your terms</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { icon: Eye, label: "Views to qualify", value: formatCount(policy.thresholdViews), hint: "Total views on your published content" },
          { icon: Percent, label: "Your revenue share", value: `${share}%`, hint: `The platform keeps ${100 - share}% of each paid enrollment` },
          { icon: Banknote, label: "Minimum withdrawal", value: money(policy.minWithdrawalMinor), hint: "The smallest amount you can request" },
        ].map(({ icon: Icon, label, value, hint }) => (
          <Card key={label} className="p-5">
            <div className="flex items-center gap-2 text-body-md font-medium text-muted">
              <Icon className="size-4 text-primary" aria-hidden="true" /> {label}
            </div>
            <p className="mt-2 text-headline-lg">{value}</p>
            <p className="mt-1 text-caption-md text-muted">{hint}</p>
          </Card>
        ))}
      </div>

      <h2 className="mt-8 mb-3 text-headline-sm">How earning works</h2>
      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <li key={title}>
            <Card className="h-full p-5">
              <div className="flex items-center gap-3">
                <span className="flex size-8 items-center justify-center rounded-full bg-primary-soft text-body-md font-semibold text-primary">{i + 1}</span>
                <Icon className="size-5 text-muted" aria-hidden="true" />
              </div>
              <p className="mt-3 font-semibold text-ink">{title}</p>
              <p className="mt-1 text-body-md text-muted">{text}</p>
            </Card>
          </li>
        ))}
      </ol>
      <p className="mt-6 flex items-start gap-2 text-caption-md text-muted">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        The platform administrator sets these terms. If they change, the new terms appear here straight away.
      </p>
    </div>
  );
}
