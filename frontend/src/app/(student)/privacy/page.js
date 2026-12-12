import { PageHeader } from "@/components/ui/display";

export const metadata = { title: "Privacy" };

const SECTIONS = [
  ["What we store", "Your name, email address and password (stored only as an Argon2 hash, never in plain text); your profile (headline, bio, picture) and settings; your learning activity (enrollments, lesson progress, watch history, likes, comments, playlists); your AskTutor questions and answers; files Tutors upload; and a log of account activity such as sign-ins and password changes."],
  ["Why", "To run your account, show your progress, keep your conversations, review and publish content, count views for Tutors' analytics, and keep the platform secure."],
  ["Cookies and browser storage", "We use only the cookies needed to keep you signed in and to protect forms against cross-site requests. There are no advertising or tracking cookies. Your browser also keeps a copy of some of your data to load pages quickly; it is cleared when you sign out."],
  ["Who else receives data", "AskTutor and subtitle translation send the lesson text and your question to the AI service the platform uses (Google Gemini). Your name and email address are never sent. When email is enabled, an email delivery service receives your address to send verification and password-reset messages."],
  ["Who can see what", "Your public profile and comments can be seen by other learners, unless you make your profile private in Settings → Privacy. Your progress, playlists and AskTutor chats are visible only to you. Tutors see totals (views, enrollments, completions), not who you are."],
  ["Your choices", "You can edit your profile, change your privacy and notification settings, see your activity history, and delete your account with its personal data in Settings → Account."],
];

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl">
      <PageHeader title="Privacy" description="How Tutorial.com handles your data. Last updated 11 December 2026" />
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
