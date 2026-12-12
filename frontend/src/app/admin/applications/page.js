import { TutorApplications } from "./TutorApplications";

export const metadata = { title: "Tutor applications" };

/** Tutor applications (K05, working assumption D4): approving adds the Tutor role. */
export default function TutorApplicationsPage() {
  return <TutorApplications />;
}
