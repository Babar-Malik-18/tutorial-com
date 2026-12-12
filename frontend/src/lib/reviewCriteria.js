import { AudioLines, BadgeCheck, Code2, FileText, Lightbulb, ShieldCheck, Target } from "lucide-react";

/**
 * Content review criteria (J04, BR-04). The SRS's content criteria, used in two places: the Checker's reference page and
 * the checklist on the review form. A Checker confirms every one before recommending approval.
 */
export const REVIEW_CRITERIA = [
  { id: "relevance", title: "Relevance", icon: Target, text: "The content teaches the programming subject and the learning objectives it states.", checks: ["Matches the chosen language or category", "Delivers what the title and description promise"] },
  { id: "accuracy", title: "Technical accuracy", icon: Code2, text: "Concepts, examples and code are technically correct.", checks: ["Code runs as shown, or errors are explained", "No outdated or misleading practices presented as current"] },
  { id: "clarity", title: "Clarity", icon: Lightbulb, text: "Explanations and lesson order are clear for the intended level.", checks: ["Ideas build in a sensible order", "Terms are explained before they are relied on"] },
  { id: "quality", title: "Audio and video quality", icon: AudioLines, text: "Speech is understandable and code on screen is legible.", checks: ["No long silences, noise or clipping", "Code text is readable at normal size"] },
  { id: "rights", title: "Originality and rights", icon: BadgeCheck, text: "No plagiarism or material the tutor has no right to use.", checks: ["No re-uploaded third-party courses", "Music, images and code samples are licensed or original"] },
  { id: "safety", title: "Privacy and safety", icon: ShieldCheck, text: "No personal or confidential information and no prohibited material.", checks: ["No visible passwords, keys or personal data", "Nothing offensive, harmful or unrelated to learning"] },
  { id: "metadata", title: "Accurate details", icon: FileText, text: "Title, description, category and lesson order represent the content.", checks: ["Thumbnail and title are not misleading", "Course lessons are in the stated order"] },
];

export const REVIEW_CRITERIA_IDS = REVIEW_CRITERIA.map((c) => c.id);
