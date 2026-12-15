"use client";

import { useState } from "react";
import { BadgeCheck, Heart, Pin, Reply } from "lucide-react";
import { api } from "@/lib/api";
import { formatDate, formatTimeAgo } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/display";
import { Pagination, usePaged } from "@/components/ui/Table";

const byNewest = (a, b) => (b.at > a.at ? 1 : b.at < a.at ? -1 : 0);

/** Pinned first, then newest; each comment's replies oldest first, so a thread reads in order. */
export function threadComments(comments) {
  const top = comments.filter((c) => !c.parentId).toSorted((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || byNewest(a, b));
  return top.map((c) => ({ ...c, replies: comments.filter((r) => r.parentId === c.id).toSorted((a, b) => byNewest(b, a)) }));
}

/** The mock keeps who liked a comment; the API sends the count and whether the viewer liked it. */
const likesOf = (c, userId) => (c.likedBy ? { liked: c.likedBy.includes(userId), count: c.likedBy.length } : { liked: Boolean(c.liked), count: c.likeCount ?? 0 });

function CommentBox({ id, label, placeholder, submitLabel, onSubmit, onCancel, autoFocus = false }) {
  const [text, setText] = useState("");
  const [error, setError] = useState(null);
  const [posting, setPosting] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    setPosting(true);
    setError(null);
    try {
      await onSubmit(text);
      setText("");
    } catch (e) {
      setError(e.message);
    } finally {
      setPosting(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="mt-3 flex flex-col gap-2">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        id={id}
        rows={2}
        maxLength={500}
        value={text}
        autoFocus={autoFocus}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-control border border-line bg-surface px-3 py-2 text-body-md focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
      />
      {error && (
        <p role="alert" className="text-caption-md font-medium text-danger-fg">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" loading={posting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

function CommentItem({ comment, user, lessonId, isTutor, onError, reply = false, children }) {
  const { liked, count } = likesOf(comment, user.id);
  const canDelete = comment.userId === user.id || isTutor || user.roles.includes("admin");
  const act = async (fn) => {
    try {
      await fn();
    } catch (e) {
      onError(e.message);
    }
  };
  return (
    <li className={cn("py-3", reply && "py-2")} aria-label={comment.pinned ? "Pinned comment" : undefined}>
      {comment.pinned && (
        <p className="mb-1 inline-flex items-center gap-1 text-caption-md font-medium text-muted">
          <Pin className="size-3.5" aria-hidden="true" /> Pinned by the Tutor
        </p>
      )}
      <p className="flex flex-wrap items-center gap-x-2 text-caption-md text-muted">
        <span className={cn("font-medium text-ink", comment.byTutor && "inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-primary")}>
          {comment.name}
          {comment.byTutor && <BadgeCheck className="size-3.5" aria-label="Tutor" />}
        </span>
        <time dateTime={comment.at} title={formatDate(comment.at)}>
          {formatTimeAgo(comment.at)}
        </time>
      </p>
      <p className="mt-0.5 text-body-md break-words whitespace-pre-line">{comment.text}</p>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <Button size="sm" variant="ghost" aria-pressed={liked} aria-label={`${liked ? "Unlike" : "Like"} comment by ${comment.name}`} onClick={() => act(() => api.engage.comments.like(user, lessonId, comment.id, !liked))}>
          <Heart className={cn("size-4", liked && "fill-current text-danger-fg")} aria-hidden="true" /> {count > 0 ? count : ""}
        </Button>
        {children}
        {isTutor && !reply && (
          <Button size="sm" variant="ghost" aria-pressed={Boolean(comment.pinned)} onClick={() => act(() => api.engage.comments.pin(user, lessonId, comment.id, !comment.pinned))}>
            <Pin className="size-4" aria-hidden="true" /> {comment.pinned ? "Unpin" : "Pin"}
          </Button>
        )}
        {canDelete && (
          <Button size="sm" variant="ghost" aria-label={`Delete comment by ${comment.name}`} onClick={() => act(() => api.engage.comments.remove(user, lessonId, comment.id, { asTutor: isTutor }))}>
            Delete
          </Button>
        )}
      </div>
    </li>
  );
}

/**
 * Comments on a lesson (M4-FE-2) with the Tutor's replies and pin, and likes on comments (M4-FE-8, owner's request
 * 2026-12-14). Only the content's own Tutor replies and pins; the API enforces this, the buttons only follow it.
 */
export function Comments({ user, lessonId, comments, tutorId }) {
  const isTutor = Boolean(user.tutorId) && user.tutorId === tutorId;
  const [replyTo, setReplyTo] = useState(null);
  const [error, setError] = useState(null);
  const threads = threadComments(comments);
  const { shown, pager } = usePaged(threads, 10);

  return (
    <Card className="mt-4 p-4">
      <h2 className="text-headline-sm">Comments ({comments.length})</h2>
      <CommentBox id="comment-text" label="Add a comment" placeholder="Add a comment…" submitLabel="Post comment" onSubmit={(text) => api.engage.comments.add(user, lessonId, text)} />
      {error && (
        <p role="alert" className="mt-2 text-caption-md font-medium text-danger-fg">
          {error}
        </p>
      )}
      <ul data-paged className="mt-3 scroll-mt-24 divide-y divide-line">
        {shown.map((c) => (
          <CommentItem key={c.id} comment={c} user={user} lessonId={lessonId} isTutor={isTutor} onError={setError}>
            {isTutor && (
              <Button size="sm" variant="ghost" aria-expanded={replyTo === c.id} onClick={() => setReplyTo(replyTo === c.id ? null : c.id)}>
                <Reply className="size-4" aria-hidden="true" /> Reply
              </Button>
            )}
            {(c.replies.length > 0 || replyTo === c.id) && (
              <div className="basis-full border-l-2 border-line pl-4">
                {replyTo === c.id && (
                  <CommentBox
                    id={`reply-${c.id}`}
                    label={`Reply to ${c.name}`}
                    placeholder={`Reply to ${c.name}…`}
                    submitLabel="Reply"
                    autoFocus
                    onCancel={() => setReplyTo(null)}
                    onSubmit={async (text) => {
                      await api.engage.comments.add(user, lessonId, text, { parentId: c.id, asTutor: true });
                      setReplyTo(null);
                    }}
                  />
                )}
                {c.replies.length > 0 && (
                  <ul aria-label={`Replies to ${c.name}`}>
                    {c.replies.map((r) => (
                      <CommentItem key={r.id} comment={r} user={user} lessonId={lessonId} isTutor={isTutor} onError={setError} reply />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </CommentItem>
        ))}
      </ul>
      <Pagination {...pager} label="Comment pages" className="mt-3" />
    </Card>
  );
}
