"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Hourglass } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { validateTutorApplication } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { Checkbox, TextAreaField, TextField } from "@/components/ui/Field";
import { Alert, Card, EmptyState, PageHeader } from "@/components/ui/display";
import { RequireRole } from "@/components/layout/RequireRole";

const NO_APPLICATIONS = [];

export function BecomeTutor() {
  return (
    <RequireRole roles={["student"]}>
      <Content />
    </RequireRole>
  );
}

function Content() {
  const { user, hasRole, switchMode } = useSession();
  const router = useRouter();
  const applications = useStoredValue(api.tutorApplications.key, NO_APPLICATIONS);
  const mine = applications.find((a) => a.userId === user.id) ?? null;

  if (hasRole("tutor")) {
    return (
      <EmptyState
        icon={CheckCircle2}
        title="You're a Tutor"
        description="Your Tutor role is active. Switch to Tutor mode to upload and manage content."
        action={
          <Button
            onClick={() => {
              switchMode("tutor");
              router.push("/studio");
            }}
          >
            Open Tutor Studio
          </Button>
        }
      />
    );
  }

  if (mine?.status === "Pending") {
    return (
      <div className="mx-auto max-w-xl">
        <EmptyState
          icon={Hourglass}
          title="Application pending"
          description={`You applied on ${formatDate(mine.submittedAt)}. An administrator will review it. You'll get the Tutor role once it is approved; you can keep learning as a Student meanwhile.`}
          action={<Button href="/dashboard">Back to dashboard</Button>}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Become a Tutor" description="Tell us about your teaching background. An administrator reviews every application." />
      {mine?.status === "Rejected" && (
        <Alert tone="danger" title="Your previous application was not approved" className="mb-4">
          {mine.note ? <>Reason: {mine.note}. </> : null}You can apply again with updated details.
        </Alert>
      )}
      <ApplicationForm key={mine?.id ?? "new"} user={user} />
    </div>
  );
}

function ApplicationForm({ user }) {
  const categories = api.catalog.listCategories();
  const [values, setValues] = useState({ bio: "", languages: [], qualifications: "", sampleUrl: "" });
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);

  const toggle = (id) => setValues((v) => ({ ...v, languages: v.languages.includes(id) ? v.languages.filter((l) => l !== id) : [...v.languages, id] }));

  const onSubmit = async (event) => {
    event.preventDefault();
    const found = validateTutorApplication(values);
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api.tutorApplications.submit(user, values);
    } catch (e) {
      setErrors(e.details ?? {});
      setFailure(e.message);
      setBusy(false);
    }
  };

  return (
    <Card className="p-5 sm:p-6">
      {failure && (
        <Alert tone="danger" className="mb-4">
          {failure}
        </Alert>
      )}
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <TextAreaField label="About you" required maxLength={1000} value={values.bio} onChange={(e) => setValues((v) => ({ ...v, bio: e.target.value }))} error={errors.bio} hint="Your background and how you like to teach." />
        <fieldset aria-describedby={errors.languages ? "languages-error" : undefined}>
          <legend className="mb-1.5 text-body-md font-medium text-ink">
            Programming languages you teach <span className="text-danger">*</span>
          </legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {categories.map((c) => (
              <Checkbox key={c.id} label={c.name} checked={values.languages.includes(c.id)} onChange={() => toggle(c.id)} />
            ))}
          </div>
          {errors.languages && (
            <p id="languages-error" role="alert" className="mt-1.5 text-caption-md font-medium text-danger-fg">
              {errors.languages}
            </p>
          )}
        </fieldset>
        <TextAreaField label="Qualifications and experience" required rows={4} maxLength={1000} value={values.qualifications} onChange={(e) => setValues((v) => ({ ...v, qualifications: e.target.value }))} error={errors.qualifications} />
        <TextField label="Link to a sample of your teaching (optional)" type="url" placeholder="https://" value={values.sampleUrl} onChange={(e) => setValues((v) => ({ ...v, sampleUrl: e.target.value }))} error={errors.sampleUrl} />
        <Button type="submit" size="lg" loading={busy}>
          Submit application
        </Button>
      </form>
    </Card>
  );
}
