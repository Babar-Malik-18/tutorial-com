/** What the Tutor reads after submitting. `preparing`: subtitles are made first, and the Admin gets it after that (M3-FE-2, M7-FE-1). */
export function submittedText({ title, minorEdit, revisionOf, preparing }) {
  const first = "Its subtitles are being made in all the languages first, which can take a few minutes. Then it goes to an administrator by itself, so you can leave this page.";
  if (minorEdit || revisionOf) {
    const stays = minorEdit ? `Your changes to “${title}” are a minor edit, so they go straight to an administrator. The published version stays live until they publish them.` : `Your changes to “${title}” are waiting for review. The published version stays live until an administrator publishes them.`;
    return preparing ? `Your changes to “${title}” are saved, and the published version stays live. Missing subtitles are being made first. Then the changes go to an administrator by themselves.` : stays;
  }
  return preparing ? `“${title}” is saved. ${first}` : `“${title}” is now waiting for an administrator to forward it to a Content Checker. You'll see feedback on your dashboard.`;
}
