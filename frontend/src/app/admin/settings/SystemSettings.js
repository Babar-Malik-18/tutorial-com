"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { usePolicy } from "@/lib/hooks";
import { PROVISIONAL_POLICY } from "@/lib/monetization";
import { parsePriceToMinor } from "@/lib/validation";
import { SUBTITLE_LANGUAGES } from "@/mocks/data/subtitles";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert, Badge, Card, PageHeader } from "@/components/ui/display";

const toDollars = (minor) => (minor / 100).toFixed(2);

/** Admin system settings (K12). Only the monetization policy values are editable; the revenue formula itself is not (TBD-01). */
export function SystemSettings() {
  const policy = usePolicy();
  const [values, setValues] = useState({ thresholdViews: String(policy.thresholdViews), tutorSharePercent: String(policy.tutorShareBp / 100), minWithdrawal: toDollars(policy.minWithdrawalMinor) });
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const categories = api.catalog.listCategories();
  const set = (field) => (event) => {
    setValues((v) => ({ ...v, [field]: event.target.value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const onSave = async (event) => {
    event.preventDefault();
    const minWithdrawalMinor = parsePriceToMinor(values.minWithdrawal);
    try {
      const found = await api.policy.save({
        thresholdViews: /^\d+$/.test(values.thresholdViews.trim()) ? Number(values.thresholdViews) : NaN,
        tutorSharePercent: /^\d+$/.test(values.tutorSharePercent.trim()) ? Number(values.tutorSharePercent) : NaN,
        minWithdrawalMinor: minWithdrawalMinor ?? NaN,
      });
      setErrors({ ...found, minWithdrawal: found.minWithdrawalMinor });
      setNotice(Object.keys(found).length ? { tone: "danger", text: "Fix the highlighted fields. The previous policy is unchanged." } : { tone: "success", text: "Monetization policy saved. Earnings, eligibility and the withdrawal minimum now use these values." });
    } catch (error) {
      setNotice({ tone: "danger", text: `${error.message} The previous policy is unchanged.` });
    }
  };

  const onReset = async () => {
    try {
      await api.policy.reset();
      setValues({ thresholdViews: String(PROVISIONAL_POLICY.thresholdViews), tutorSharePercent: String(PROVISIONAL_POLICY.tutorShareBp / 100), minWithdrawal: toDollars(PROVISIONAL_POLICY.minWithdrawalMinor) });
      setErrors({});
      setNotice({ tone: "success", text: "Restored the default terms." });
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="System settings" description="Platform-wide configuration." />
      <Card className="p-6" as="section" aria-labelledby="policy">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="policy" className="text-headline-md">
            Monetization policy
          </h2>
        </div>
        <p className="mt-1 text-body-md text-muted">
          The terms every tutor earns under. Changes apply straight away to eligibility, earnings and the withdrawal minimum, and tutors see them on their Monetization page.
        </p>
        {notice && (
          <Alert tone={notice.tone} className="mt-4">
            {notice.text}
          </Alert>
        )}
        <form onSubmit={onSave} noValidate className="mt-4 grid gap-4 sm:grid-cols-3">
          <TextField label="Qualified views for eligibility" inputMode="numeric" value={values.thresholdViews} onChange={set("thresholdViews")} error={errors.thresholdViews} hint="Default: 5,000" />
          <TextField label="Tutor share (%)" inputMode="numeric" value={values.tutorSharePercent} onChange={set("tutorSharePercent")} error={errors.tutorSharePercent} hint="The platform keeps the rest" />
          <TextField label="Minimum withdrawal (USD)" inputMode="decimal" value={values.minWithdrawal} onChange={set("minWithdrawal")} error={errors.minWithdrawal} />
          <div className="flex flex-wrap gap-3 sm:col-span-3">
            <Button type="submit">Save policy</Button>
            <Button type="button" variant="secondary" onClick={onReset}>
              Restore defaults
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-6" as="section" aria-labelledby="categories">
        <h2 id="categories" className="text-headline-md">
          Programming categories
        </h2>
        <p className="mt-1 text-body-md text-muted">Tutorial.com is dedicated to programming. Tutors choose one of these categories for each video or course.</p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {categories.map((c) => (
            <li key={c.id}>
              <Badge tone="brand">{c.name}</Badge>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="p-6" as="section" aria-labelledby="languages">
        <h2 id="languages" className="text-headline-md">
          Subtitle and AskTutor languages
        </h2>
        <p className="mt-1 text-body-md text-muted">Learners can choose any of these for subtitles and for AskTutor replies. The interface itself is English only.</p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {SUBTITLE_LANGUAGES.map((l) => (
            <li key={l.code}>
              <Badge>{l.label}</Badge>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
