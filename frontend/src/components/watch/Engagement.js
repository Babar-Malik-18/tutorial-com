"use client";

import { useEffect, useState } from "react";
import { Download, Eye, FileText, Heart, ListPlus, MessageSquare, Share2, Users } from "lucide-react";
import { ShareDialog } from "@/components/watch/ShareDialog";
import { ReportButton } from "@/components/watch/ReportDialog";
import { Comments } from "@/components/watch/Comments";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { formatCount, formatDate, formatTimeAgo } from "@/lib/format";
import { saveFile, saveTranscript } from "@/lib/transcript";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/display";
import { SaveDialog } from "@/components/watch/SaveDialog";

const NONE = [];

/**
 * Like, share, save to playlist, notes download (the transcript when there are no notes) and comments for a lesson (M4-FE-2, M4-FE-3, M4-FE-5), with the public
 * counters above them: views, enrollments (courses), likes, comments and when it was published. The counts are real.
 * `between` renders between the actions and the comments: the course's lessons or the playlist being played.
 */
export function Engagement({ user, course, lesson, stats = course, between = null }) {
  const likedList = useStoredValue(api.engage.likes.key(user.id), NONE);
  const liked = likedList.includes(lesson.id);
  const likeCount = api.engage.likes.count(lesson.id);
  const comments = useStoredValue(api.engage.comments.key(lesson.id), NONE);
  useStoredValue(api.engage.playlists.key(user.id), NONE);
  const lists = api.engage.playlists.list(user.id);
  // Real API: comments and the like count live on the server and are loaded when a lesson opens. The mock keeps them locally.
  useEffect(() => {
    api.engage.loadLesson?.(user, lesson.id);
  }, [user?.id, lesson.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const [notice, setNotice] = useState(null);
  const [saveOpen, setSaveOpen] = useState(false);

  const run = async (action, success) => {
    try {
      await action();
      if (success) setNotice({ tone: "success", text: success });
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    }
  };

  const [shareOpen, setShareOpen] = useState(false);
  // A standalone video plays as a one-lesson item whose course id is its own id: share the video page, otherwise the course page.
  const sharePath = course.id === lesson.id ? `/videos/${lesson.id}` : `/courses/${course.id}`;

  // The Tutor's own notes file with the real API (M4-FE-5); the demo offers a sample text file.
  const notesFile = lesson.notes?.uploadId ? lesson.notes : null;
  const hasNotes = api.uploads.mock || Boolean(notesFile);
  const [downloading, setDownloading] = useState(false);
  const downloadNotes = async () => {
    setDownloading(true);
    try {
      const blob = notesFile ? await api.uploads.readNotes(notesFile.uploadId) : new Blob([api.engage.notes.sample(course.title, lesson.title)], { type: "text/plain" });
      saveFile(blob, notesFile?.fileName ?? `${lesson.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-notes.txt`);
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setDownloading(false);
    }
  };

  // Without a notes file, the transcript is the download (owner's request, 2026-12-28): in the viewer's subtitle language when
  // it is ready, otherwise in the language of the lesson's own subtitles.
  const tracks = lesson.subtitleTracks ?? [];
  const wanted = useStoredValue(api.preferences.languageKey(user.id), "en");
  const downloadTranscript = async () => {
    setDownloading(true);
    try {
      let code = wanted;
      let cues = tracks.some((t) => t.language === code) || code === "off" ? null : await api.uploads.autoCaptions(course.id, lesson.id, code, { savedOnly: true }).catch(() => null);
      if (!cues) {
        const track = tracks.find((t) => t.language === code) ?? tracks.find((t) => t.language === "en") ?? tracks[0];
        code = track.language;
        cues = (await api.uploads.readSubtitle(track.uploadId)).cues;
      }
      const language = api.subtitles.listLanguages().find((l) => l.code === code)?.label ?? code;
      saveTranscript({ title: lesson.title, courseTitle: course.title, language, cues }, code);
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setDownloading(false);
    }
  };

  const savedIn = lists.filter((p) => p.items.some((i) => i.lessonId === lesson.id)).length;

  return (
    <section aria-label="Lesson interactions" className="mt-6">
      <ul aria-label="Stats" className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption-md text-muted">
        {typeof stats?.views === "number" && (
          <li className="inline-flex items-center gap-1">
            <Eye className="size-3.5" aria-hidden="true" /> {formatCount(stats.views)} {stats.views === 1 ? "view" : "views"}
          </li>
        )}
        {typeof stats?.enrolledCount === "number" && (
          <li className="inline-flex items-center gap-1">
            <Users className="size-3.5" aria-hidden="true" /> {formatCount(stats.enrolledCount)} {stats.enrolledCount === 1 ? "student" : "students"}
          </li>
        )}
        <li className="inline-flex items-center gap-1">
          <Heart className="size-3.5" aria-hidden="true" /> {formatCount(likeCount)} {likeCount === 1 ? "like" : "likes"}
        </li>
        <li className="inline-flex items-center gap-1">
          <MessageSquare className="size-3.5" aria-hidden="true" /> {formatCount(comments.length)} {comments.length === 1 ? "comment" : "comments"}
        </li>
        {stats?.updatedAt && <li title={formatDate(stats.updatedAt)}>Published {formatTimeAgo(stats.updatedAt)}</li>}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button variant={liked ? "primary" : "secondary"} size="sm" aria-pressed={liked} onClick={() => run(() => api.engage.likes.toggle(user, lesson.id))}>
          <Heart className="size-4" aria-hidden="true" /> {liked ? "Liked" : "Like"} · {likeCount}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setShareOpen(true)}>
          <Share2 className="size-4" aria-hidden="true" /> Share
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setSaveOpen(true)}>
          <ListPlus className="size-4" aria-hidden="true" /> {savedIn ? "Saved" : "Save"}
        </Button>
        {hasNotes && (
          <Button variant="secondary" size="sm" onClick={downloadNotes} loading={downloading} title={notesFile ? notesFile.fileName : "Sample notes (demo)"}>
            <Download className="size-4" aria-hidden="true" /> Notes
          </Button>
        )}
        {!hasNotes && tracks.length > 0 && (
          <Button variant="secondary" size="sm" onClick={downloadTranscript} loading={downloading} title="Download the transcript as a text file">
            <FileText className="size-4" aria-hidden="true" /> Transcript
          </Button>
        )}
        <ReportButton user={user} contentId={course.id} lessonId={lesson.id === course.id ? null : lesson.id} title={lesson.id === course.id ? lesson.title : `${course.title}: ${lesson.title}`} />
      </div>
      {notice && (
        <Alert tone={notice.tone} className="mt-3">
          {notice.text}
        </Alert>
      )}

      {between}

      <Comments user={user} lessonId={lesson.id} comments={comments} tutorId={course.tutorId} />

      <ShareDialog open={shareOpen} onClose={() => setShareOpen(false)} path={sharePath} title={lesson.id === course.id ? lesson.title : course.title} />

      <SaveDialog open={saveOpen} onClose={() => setSaveOpen(false)} user={user} lists={lists} item={{ courseId: course.id, lessonId: lesson.id, lessonTitle: lesson.title, courseTitle: course.title }} />
    </section>
  );
}
