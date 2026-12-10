import { PageHeader } from "@/components/ui/display";

export const metadata = { title: "Terms of use" };

const SECTIONS = [
  ["About Tutorial.com", "Tutorial.com is a learning platform for programming courses and videos, built as a Final Year Project at Air University. Tutors publish lessons after a Content Checker reviews them and an Administrator approves them."],
  ["Your account", "Give accurate details when you sign up and keep your password private. You are responsible for what happens in your account. If you think someone else used it, change your password: that signs out every other device."],
  ["Acceptable use", "Use the platform to learn and teach programming. Do not upload content you have no right to share, anything illegal or harmful, or malware. Be respectful in comments. Do not try to get around the review process, the access rules or the usage limits."],
  ["Content you upload", "Tutors keep the rights to their videos, subtitles and course material. By submitting content you allow Tutorial.com to store it, review it and show it to learners on the platform. Administrators may remove content that breaks these terms."],
  ["AskTutor and AI translation", "AskTutor answers and AI-translated subtitles are written by an AI model. They can be wrong or incomplete: check important information against the lesson and other sources."],
  ["Payments", "Card payments and payouts are not active. No real money is charged or paid out on this platform at this time."],
  ["Ending your account", "You can delete your account in Settings → Account. We may suspend accounts that break these terms."],
  ["No warranty", "The platform is provided as it is, without guarantees of availability or fitness for a particular purpose, to the extent the law allows."],
];

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl">
      <PageHeader title="Terms of use" description="Last updated 11 December 2026" />
      <div className="flex flex-col gap-6">
        {SECTIONS.map(([title, text]) => (
          <section key={title}>
            <h2 className="text-headline-sm">{title}</h2>
            <p className="mt-1 text-body-md text-body">{text}</p>
          </section>
        ))}
      </div>
    </article>
  );
}
