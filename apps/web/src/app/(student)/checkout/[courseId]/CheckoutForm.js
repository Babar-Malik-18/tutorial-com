"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, CreditCard, Lock, XCircle } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useMyLearning } from "@/lib/hooks";
import { formatDate, formatDurationLong, formatPrice, pluralize } from "@/lib/format";
import { validateCheckout, formatCardNumber, formatExpiry } from "@/lib/validation";
import { getResumeLesson } from "@/lib/progress";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert, Card } from "@/components/ui/display";
import { CourseThumb } from "@/components/course/CourseCard";

export function CheckoutForm({ course, tutorName }) {
  const { user } = useSession();
  const { enrollments } = useMyLearning(user?.id);
  const [values, setValues] = useState({ name: user?.name ?? "", cardNumber: "", expiry: "", cvc: "" });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("form"); // form | processing | success | failed
  const [result, setResult] = useState(null);
  const firstLesson = getResumeLesson(course, []);

  if (enrollments[course.id] && status === "form") {
    return (
      <Outcome icon={CheckCircle2} tone="success" title="You already own this course">
        <Button href={`/courses/${course.id}/learn/${getResumeLesson(course, enrollments[course.id].completedLessonIds).id}`}>Go to course</Button>
      </Outcome>
    );
  }

  if (status === "success") {
    return (
      <Outcome icon={CheckCircle2} tone="success" title="Payment successful" description="You're enrolled. The course is now in Your Courses.">
        <dl className="mx-auto mt-2 grid w-full max-w-sm grid-cols-2 gap-y-2 rounded-control bg-page p-4 text-left text-body-md">
          <dt className="text-muted">Course</dt>
          <dd className="text-right font-medium text-ink">{course.title}</dd>
          <dt className="text-muted">Amount</dt>
          <dd className="text-right font-medium text-ink">{formatPrice(result.amountMinor)}</dd>
          <dt className="text-muted">Card</dt>
          <dd className="text-right font-medium text-ink">•••• {result.last4}</dd>
          <dt className="text-muted">Date</dt>
          <dd className="text-right font-medium text-ink">{formatDate(result.createdAt)}</dd>
          <dt className="text-muted">Reference</dt>
          <dd className="text-right font-mono text-caption-md text-ink">{result.id}</dd>
        </dl>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button href={`/courses/${course.id}/learn/${firstLesson.id}`}>Start course</Button>
          <Button variant="secondary" href="/my-courses">
            Your courses
          </Button>
        </div>
      </Outcome>
    );
  }

  if (status === "failed") {
    return (
      <Outcome icon={XCircle} tone="danger" title="Payment failed" description={result}>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => setStatus("form")}>Try again</Button>
          <Button variant="secondary" href={`/courses/${course.id}`}>
            Back to course
          </Button>
        </div>
      </Outcome>
    );
  }

  const onChange = (field, formatter) => (event) => {
    const value = formatter ? formatter(event.target.value) : event.target.value;
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    const found = validateCheckout(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setStatus("processing");
    try {
      const payment = await api.payments.checkout({ userId: user.id, courseId: course.id, cardNumber: values.cardNumber });
      setResult(payment);
      setStatus("success");
    } catch (e) {
      setResult(e.message);
      setStatus("failed");
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <Link href={`/courses/${course.id}`} className="mb-4 inline-flex items-center gap-1.5 text-body-md font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to course
      </Link>
      <h1 className="text-headline-lg">Checkout</h1>
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <Card className="p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-headline-sm">
            <CreditCard className="size-5 text-primary" aria-hidden="true" /> Card payment
          </h2>
          <Alert tone="warning" className="mt-4" title="Sandbox payment: do not enter real card details">
            Use test card 4242 4242 4242 4242 for a successful payment, or 4000 0000 0000 0002 to simulate a declined card. Any future expiry date and any 3-digit CVC work.
          </Alert>
          <form noValidate onSubmit={onSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
            <TextField className="sm:col-span-2" label="Name on card" required autoComplete="cc-name" value={values.name} onChange={onChange("name")} error={errors.name} />
            <TextField className="sm:col-span-2" label="Card number" required inputMode="numeric" autoComplete="cc-number" placeholder="1234 5678 9012 3456" value={values.cardNumber} onChange={onChange("cardNumber", formatCardNumber)} error={errors.cardNumber} />
            <TextField label="Expiry (MM/YY)" required inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY" value={values.expiry} onChange={onChange("expiry", formatExpiry)} error={errors.expiry} />
            <TextField label="CVC" required inputMode="numeric" autoComplete="cc-csc" placeholder="123" maxLength={4} value={values.cvc} onChange={onChange("cvc", (v) => v.replace(/\D/g, ""))} error={errors.cvc} />
            <Button type="submit" size="lg" className="sm:col-span-2" loading={status === "processing"}>
              <Lock className="size-4" aria-hidden="true" /> Pay {formatPrice(course.priceMinor)}
            </Button>
          </form>
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 text-headline-sm">Order summary</h2>
          <CourseThumb course={course} />
          <p className="mt-3 font-semibold text-ink">{course.title}</p>
          <p className="text-body-md text-muted">{tutorName}</p>
          <p className="mt-1 text-caption-md text-muted">
            {pluralize(course.lessonCount, "lesson")} · {formatDurationLong(course.durationSec)}
          </p>
          <div className="mt-4 flex justify-between border-t border-line pt-4 text-body-lg font-semibold text-ink">
            <span>Total</span>
            <span>{formatPrice(course.priceMinor)}</span>
          </div>
          <p className="mt-1 text-caption-md text-muted">Charged in USD. Access starts once the payment is confirmed.</p>
        </Card>
      </div>
    </div>
  );
}

function Outcome({ icon: Icon, tone, title, description, children }) {
  return (
    <Card className="mx-auto max-w-xl p-8 text-center">
      <span className={`mx-auto flex size-14 items-center justify-center rounded-full ${tone === "success" ? "bg-success-bg text-success-fg" : "bg-danger-bg text-danger-fg"}`}>
        <Icon className="size-7" aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-headline-lg">{title}</h1>
      {description && <p className="mt-1 text-body-md text-muted">{description}</p>}
      <div className="mt-5">{children}</div>
    </Card>
  );
}
