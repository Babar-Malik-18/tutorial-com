"use client";

import { useState } from "react";
import { TextAreaField } from "@/components/ui/Field";
import { chaptersToText, parseChapters } from "@/lib/chapters";

/**
 * Chapters for a video or lesson (M3-FE-12, owner's request 2026-12-14): one per line, "m:ss Title". Learners see them as
 * marks on the seek bar and can jump to each one. Lines that can't be read are named, and only readable lines are kept.
 */
export function ChaptersField({ value = [], lengthSec = 0, onChange, label = "Chapters (optional)" }) {
  const [text, setText] = useState(() => chaptersToText(value));
  const { errors } = parseChapters(text, lengthSec);
  return (
    <TextAreaField
      label={label}
      rows={4}
      maxLength={4000}
      value={text}
      placeholder={"0:00 Introduction\n1:30 Setting up\n4:05 Writing the first test"}
      hint="One chapter per line: a start time, then a title. Learners see them on the seek bar."
      error={errors[0]}
      onChange={(e) => {
        setText(e.target.value);
        onChange(parseChapters(e.target.value, lengthSec).chapters);
      }}
    />
  );
}
