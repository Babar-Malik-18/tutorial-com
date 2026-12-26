# 4. Open questions and pending decisions

## 4.1 Decisions needed from the supervisor

| # | Topic | Current behaviour (provisional) | Decision needed |
|---|---|---|---|
| 1 | Amendment v1.1 | Written 14 Dec 2026 and implemented in full | Sign-off of the amendment as a whole |
| 2 | Final approval authority (D3) | The Content Checker recommends; the Administrator decides, and may also publish or return content directly | Confirm D3 |
| 3 | Review criteria (J04, BR-04) | The Checker's checklist uses seven criteria based on the SRS's *proposed* list (p. 69): relevance, technical accuracy, clarity, audio and video quality, originality and rights, privacy and safety, accurate details. Approval needs every item ticked. | Approve or change the criteria |
| 4 | Unverified accounts | A new account cannot sign in until its email is verified | Confirm. This is a security choice, not an SRS requirement. |
| 5 | Account deletion (G12) | Not offered | Should users be able to delete or deactivate their accounts? |
| 6 | Account details | Profile picture limit, notification categories and events, activity events; no mandatory notices | Confirm the provisional choices |
| 7 | Tutor application criteria | Set by the project owner on 12 Dec 2026 | Approve, then record them in the SRS |
| 8 | Monetization (M10), six items | Card payment is a sandbox only (D13). The demo build shows labelled demo earnings and withdrawals; the real API refuses paid enrolment. | Revenue formula; view threshold and which views count; withdrawal policy; payment provider and refunds; the Administrator's user actions; the settings screen (K12) |
| 9 | Backups (NFR-03, NFR-27) | None: the free database tier has no automated backups | Accept as a free-plan limit, or require scheduled exports |
| 10 | Usability study (NFR-04) | Not run. The load and response-time targets were measured on 19 Dec 2026 and are met (test-evidence.md, 2.5). | Required for the final evaluation? |
| 11 | Quizzes and certificates | Out of scope (SRS Table 1.1). Not built. The project owner's proposed design is in 4.4. | Approve the scope change, then record it in an SRS amendment |

## 4.2 Actions for the project owner

- Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on Render so that Google sign-in works on the live site.

## 4.3 Changes after Amendment v1.1, to record in the next amendment

These were built on 15–16 December at the project owner's request, after v1.1 was written. All are implemented and tested.

| Area | Change |
|---|---|
| **M3-FE-8 Edit uploaded content (changed)** | Editing published content creates a revision while the published version stays live. The published video, and the video of each existing lesson, cannot be replaced; new lessons bring their own video. |
| | Each edit records what changed (field, before, after). The Tutor, the Checker and the Administrator see the same list. An edit with no changes cannot be submitted. |
| | An edit that changes only the title, description or thumbnail is a *minor edit*: it goes straight to the Administrator without a Checker. |
| | A Tutor can withdraw an edit that is still under review, until a Checker has made a recommendation. |
| | An edit whose published original was removed can no longer be submitted or published. |
| | The Administrator's decision applies only to the version they opened. |
| **Review queues** | The Administrator's approvals page and the Checker's queue list edit reviews apart from new content. |
| | The Administrator can mark work as urgent, and urgent work is listed first. |
| | For courses, the Checker ticks each lesson as reviewed; both roles see the progress. |
| **Checker workload (BR-21, refined)** | A video takes one of the Checker's five places; a course takes one place per lesson, up to five. |
| **Followers (M2-FE-8, extended)** | The Tutor sees followers over time and which course brought each follower; learners have a Following feed. |
| **Playlists (M4-FE-3, extended)** | Rename and delete playlists, plus a fixed "Watch later" list and a "Save to…" dialog. |
| **Long lists** | Notifications, courses, comments, playlists, reports and appeals are shown in pages. |
| **Hosting (NFR-11, NFR-20)** | The browser reaches the API through the web app's own `/api/v1` relay, so sign-in cookies are first-party (`SameSite=Lax`) and Safari signs in on the live site. |

## 4.4 Planned for later (not in the current release)

- Payments in Stripe test mode, with Tutor payouts. This needs the decisions in row 8.
- A Checker's part in categorizing content, video transcripts, and AI-generated notes. Their scope has not been defined yet.
- **Quizzes and certificates** (proposed by the project owner, 26 Dec 2026). Built only after the supervisor approves the scope change (row 11) and after Payments, because only paid courses can be certified.
  - **Quizzes:** any course may have a quiz for each module and a final quiz. Passing a module's quiz unlocks the next module, and passing the quizzes counts toward completing the course. Quizzes are optional in free courses and required for certification.
  - **Question authors:** the Tutor writes questions, or Gemini drafts them only from the course's own subtitles. The Tutor must accept each drafted question before it is used.
  - **Review:** the Content Checker reviews the Tutor-written quizzes in every paid course. Questions drafted by Gemini and quizzes in free courses are not reviewed by the Checker.
  - **Certification:** only paid, published courses can be certified; free courses never can. The Tutor sends a separate certification request for each course. The Administrator sees every question and approves the course's certification once. Certified courses show a badge, and the course page lists what a learner must do to earn the certificate.
  - **Certificate:** issued automatically to each learner who passes. It carries the Tutor's and Tutorial.com's signatures, the course, the date, a certificate ID and a QR code that links to a public verification page. The learner confirms or edits their name when claiming it; once issued, the name cannot change. The Administrator can revoke a certificate.
  - **Pass marks and attempt limits:** modelled on Coursera's, checked against Coursera's published policy when the amendment is written, and adjustable by the Administrator. Grading happens on the server, and correct answers are never sent to the browser.
  - **Build order:** (1) quizzes and module unlocking; (2) certification requests and certificates; (3) question drafting with Gemini; (4) partner companies that can offer certificates.
