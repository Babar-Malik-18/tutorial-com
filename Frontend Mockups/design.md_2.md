# TUTORIAL.COM — STITCH AI COMPLETE PROMPT + ATTACHMENT GUIDE
Prepared from the existing Tutorial.com Stitch Prompt Pack.

IMPORTANT: Use ONE Stitch project for the entire product. Do not start a new project for every screen.
Target: high-fidelity desktop web app, 1440 × 900. Approximately 95 screens total; generate the 33 Core screens first, then the remaining screens.

## 1. WHAT TO ATTACH — PREPARE THESE FILES FIRST

ATTACHMENT A — FINAL SCOPE PDF (REQUIRED; SOURCE OF TRUTH)
Attach: “Final-Scope Docx(Tutorial.com) Ye wala final hai.pdf”
Purpose: requirements, roles, modules, required screens, flows, and exclusions.
Rule: if a mockup conflicts with the final scope, follow the final scope for functionality.

ATTACHMENT B — OLD MOCKUP REFERENCES (REQUIRED; VISUAL REFERENCE)
Attach “Mockup drafts.docx” if it contains the original mockups, and also upload individual image exports/screenshots of all five references if available:
1. Chatbot
2. Home
3. Student-dash
4. Student-home
5. Students-profile
Purpose: preserve the original product’s visual identity and understand how each screen should look.
Important: use all five; do not discard one because the earlier prompt pack refers to four old mockups.

ATTACHMENT C — ORIGINAL LOGO (STRONGLY RECOMMENDED)
Attach the original Tutorial.com logo as PNG/SVG if available. If the logo is embedded in the mockups, still upload a clean logo file if possible.
Rule: preserve it; do not invent a replacement logo.

OPTIONAL ATTACHMENT D — REFERENCE SCREENSHOT OF THE APPROVED HOME
After Home is approved, attach a screenshot/export of the approved B01 Home when asking Stitch to create screens if the tool begins drifting. This is the design-system reference, not a replacement for the scope PDF.

Do NOT attach unrelated project files, source code, notebooks, or screenshots that do not describe the Tutorial.com UI.

## 2. ORDER OF OPERATIONS IN STITCH

STEP 1 — Create one Stitch project:
Project name: Tutorial.com — Complete FYP UI/UX

STEP 2 — Upload attachments A, B, C before generating screens.

STEP 3 — Paste the MASTER PROMPT below once. Ask Stitch to generate ONLY B01 Home first.

STEP 4 — Compare B01 Home against the original “Home” mockup. Fix the logo, header, sidebar, colors, spacing, typography, hero and card layout before continuing.

STEP 5 — After Home is approved, paste the DESIGN-SYSTEM LOCK PROMPT below once.

STEP 6 — Generate one screen per request, using its matching screen-specific prompt from the full screen list below. Do not ask Stitch to generate all 95 screens in one prompt.

STEP 7 — Generate the Core screens first in the order listed in the “Core-first generation order” section below. Then generate all remaining screens A–K.

STEP 8 — Once screens exist, paste the PROTOTYPE WIRING PROMPT and connect/test the required flows. A visually drawn button is not proof of a working link; click through the prototype to verify it.

If Stitch starts changing the style, reattach or select the approved Home reference and paste the STYLE RECOVERY PROMPT before rerunning the affected screen.

## 3. MASTER PROMPT — PASTE FIRST

Design a desktop web application (1440 x 900 canvas, web only, no mobile layouts) called “Tutorial.com”. It is a YouTube-style video platform for PROGRAMMING EDUCATION ONLY, with admin-verified courses, AI-assisted subtitles and an AI tutor chatbot named “AskTutor AI”. It is a university final-year project, so every screen must look like one polished, professional, consistent product.

SOURCE PRIORITY:
1. The uploaded final scope PDF is the source of truth for requirements and functionality.
2. The five old Tutorial.com mockups are the visual reference: Chatbot, Home, Student-dash, Student-home, and Students-profile.
3. The original logo file is authoritative for the logo.
Do not silently drop any reference. If an old mockup conflicts with the final scope, follow the scope for functionality but preserve the visual language where possible.

ROLES (one app): Student, Tutor (every tutor is also a student and can switch between a Student dashboard and a Tutor dashboard), Admin, Content Checker.

VISUAL STYLE:
- Light theme, clean and airy, rounded corners, soft shadows. Page background #F8FAFC, cards white #FFFFFF, borders #E2E8F0.
- Primary blue #2563EB for buttons, links, active items and progress bars. Deep navy #1E3A8A. Teal #0E7490.
- Hero banners, profile covers and auth side panel: gradient left to right from navy #1E3A8A to teal #0E5A6E. Profile covers also carry a faint dot grid.
- AI accent (AskTutor cards, send button): gradient #0EA5E9 to #2563EB.
- Text: headings #0F172A, body #475569, muted #64748B.
- Status tints: blue #E8F0FE; green #DCFCE7 with #166534 text; orange #FFEDD5 with #9A3412 text; red #FEE2E2 with #991B1B text; grey #F1F5F9.
- Thumbnails are flat pastel placeholders (lavender, mint, blush, sky blue), never photos. Dark rounded duration badge bottom-right. A blue “FULL COURSE” badge top-left on courses.
- Font: Inter. H1 32 bold, H2 24 bold, H3 18 semibold, body 14, caption 12.
- Radius: cards 16, thumbnails 12, buttons and inputs 10, chips fully round. Outline icons, 20px, 1.75 stroke.
- Preserve the uploaded Tutorial.com logo. If the original logo cannot be used directly, reproduce it as a dark navy rounded-square tile with a cyan brain-and-graduation-cap line icon, then “Tutorial.com” in bold blue #1D4ED8.

APP SHELLS (reuse exactly, never redesign):
1. STUDENT SHELL (all student and tutor-as-student screens). Top bar 64px white with bottom border: hamburger, logo; centered pill search field “Search for courses, videos, tutors...” with a “Search” segment on its right; right side: “+ Create” outlined button, notification bell with red dot, round gradient avatar with initials “BA”. Left sidebar 240px white: Home, Explore, Dashboard; divider; group “You >” with Your Profile, Your Courses, History, Your Videos, Watch Later, Liked Videos; divider; label “AI FEATURES” with AskTutor AI Chat; divider; label “SUBSCRIPTIONS” with small tutor avatars and names. The active item is a light-blue #E8F0FE pill with blue text and icon.
2. TUTOR SHELL: same top bar. Sidebar: Tutor Dashboard, Content, Upload, Monetization, Earnings, Withdrawals, then a button “Switch to Student”. Same styling and active state.
3. ADMIN SHELL: same top bar without the search field, with a small “Admin” badge next to the logo. Sidebar: Dashboard, Content Approvals, All Content, Users, Payments, Withdrawals, Reports, Complaints, System Settings.
4. CONTENT CHECKER SHELL: same as Admin with a “Content Checker” badge. Sidebar: Dashboard, Review Queue, Review Criteria, Reviewed History.
5. AUTH LAYOUT: split screen. Left 45%: navy to teal gradient panel with the logo, headline “Learn Smarter. Achieve More.” and the line “AI-powered personalized learning and verified programming courses.” Right 55%: white, centered 420px form card.

SHARED COMPONENTS: video card (16:9 thumbnail, round tutor avatar with initial, bold 2-line title, grey tutor name, views and age); course card (same plus FULL COURSE badge, lesson count, “Free” green chip or price chip); data tables with grey header row and hover rows; modals 480px wide, radius 16, dimmed overlay; toasts bottom-center; status chips: Draft grey, Pending Review orange, Approved green, Rejected red, Free green, Paid blue; progress bars blue on #E2E8F0.

CONTENT RULES: all sample content is about programming (Python, JavaScript, Web Dev, Data Science, AI & ML, Cyber Security, Cloud & DevOps). Category chips used everywhere: All, Programming, Python, JavaScript, Web Dev, Data Science, AI & ML, Cyber Security, Cloud & DevOps. Use sample names and courses consistently as specified in the attached screen prompt pack. Language pickers list English, Urdu, Hindi, Bengali, Chinese. Prices in US dollars.

STRICT RULES:
- Design only the screen I describe. Do not add features, menu items, widgets, badges or sections that are not described.
- No certificates, quizzes, assignments, streaks, Shorts, course ratings/reviews, live classes, offline video downloads, social-login buttons, or mobile layouts.
- Keep the same shell, spacing, colors and components on every screen.
- Use realistic filled content, never lorem ipsum.
- Name each frame with its ID and title, for example “B01 Home”.
- If all screens cannot be generated at once, generate in order A, B, C... and keep frame names stable so links can be wired.

FIRST TASK: Generate ONLY “B01 Home” at high fidelity. Use the uploaded Home mockup as the primary visual reference, and the other four mockups to maintain the same product identity. Do not generate any other screen yet.

## 4. B01 HOME PROMPT — PASTE AFTER THE MASTER PROMPT

Create ONLY frame “B01 Home”. Use the STUDENT SHELL with Home active. Recreate the existing Home mockup using the attached original Home reference. Keep the top bar at 64px and sidebar at 240px. Under the top bar, show a category chip row (All active, then the category list). Add a navy-to-teal hero banner with radius 16: headline “Learn Smarter. Achieve More.”, line “Experience the future of education with AI-powered personalized learning and interactive tutoring.”, buttons “Explore Courses” (white) and “Try AskTutor AI” (translucent with AI icon). Then four content rows, each with a heading and 4-column card grid: “Recommended for you” (first card FULL COURSE “Complete Python Masterclass for Beginners” 12:45:00, then the other sample videos), “Trending now”, “Recently viewed”, “Related courses based on your watch history”. Use flat pastel thumbnails, not photos. Use the same logo, Inter typography, spacing, card style, and colors as the references. Realistic content only. Do not generate other screens.

## 5. AFTER HOME IS APPROVED — DESIGN SYSTEM LOCK PROMPT

The B01 Home screen is now the approved visual baseline. Keep its exact design system for every future frame: same Tutorial.com logo, Inter font, colors, page background, header height, sidebar width, icons, border styles, corner radii, spacing, buttons, category chips, video/course cards, status chips, and typography. Reuse the exact Student, Tutor, Admin, Content Checker, and Auth shells from the master prompt. Do not redesign or reinterpret the shell. Only change the main content area to match the specific screen prompt. Preserve desktop-only 1440 × 900 dimensions. Generate only the screen I request, with its exact frame ID and title.

## 6. SINGLE-SCREEN GENERATION PREFIX — USE BEFORE EACH SCREEN PROMPT

Continue in the existing Tutorial.com Stitch project. Follow the uploaded final scope PDF for functionality and the five old mockups plus approved “B01 Home” for visual style. Use the locked design system and the correct shell for this role. Generate ONLY the requested screen: [SCREEN ID] [SCREEN TITLE]. Do not create other screens or invent additional features. Keep high-fidelity desktop web design at 1440 × 900. Name the frame exactly “[SCREEN ID] [SCREEN TITLE]”. Use realistic sample content and preserve consistent components.

Then paste the exact screen-specific prompt for the requested ID from the full prompt pack below.

## 7. CORE-FIRST GENERATION ORDER

Generate these first (one at a time), so the main storyboard works before you fill out every supporting state:

B01 Home
F01 Student Dashboard
G01 Your Profile / Home Tab
E01 AskTutor AI Chat
A03 Login
A01 Sign Up
A04 Forgot Password
B03 Search Results
C01 Watch Page
C02 Watch Page, Subtitle Selection
C03 Watch Page, AskTutor Panel
D01 Course Detail, Paid
D04 Checkout
D05 Payment Successful
D07 Course Player
D08 Your Courses
F02 Tutor Dashboard
H02 Upload Video, Step 1 File
H03 Upload Video, Step 2 Details
H06 Create Course, Details
H07 Course Curriculum Builder
H08 Create Course, Review and Submit
H10 Content Manager
I02 Earnings
J02 Review Queue
J03 Content Review (Course)
K01 Admin Dashboard
K02 Content Approvals
K04 All Content and Status
K05 Users Management
K09 Withdrawal Requests
K11 Complaints

After these, generate every remaining screen from the screen list in the attached prompt pack. Do not skip supporting states if your deliverable requires all ~95 designs.

## 8. PROTOTYPE WIRING PROMPT — USE AFTER THE REQUIRED SCREENS EXIST

Now connect the Tutorial.com frames into a clickable prototype. Use the exact frame IDs and titles already created. Do not redesign any screen. Every visible interactive control must have a meaningful destination or state: navigation items open their matching frames, tabs switch to their corresponding states, dropdowns and menus open/close, modals open and dismiss, form buttons move to the next step or show validation/success/error states, and video controls show appropriate player states where supported. Do not invent screens or destinations that are not in the approved screen list. Use these storyboards:

Student onboarding: A01 → A02 → A03 → B01
Password recovery: A03 → A04 → A05 → A06 → A07 → A03
Learn with AskTutor: B01 → C01 → C02 → C03 → E01
Enroll in a free course: B03 → D02 → D03 → D07 → D09
Buy a paid course: B01 → D01 → D04 → D05 → D07
Payment failure: D01 → D04 → D06 → D04
Become a tutor: H16 → A09 → A10 → K05 → H01
Publish a course: H06 → H07 → H08 → H09 → K02 → K03 → J02 → J03 → J05 → K04 → F04 → H10
Rejected course resubmitted: H10 → H13 → H12 → H08 → H09
Tutor earnings and withdrawal: F02 → I01 → I02 → I03 → K09 → I04
Complaint handling: C09 → K11 → K06 → K07

Before finishing, test each path by clicking from the first frame to the final frame. If a required frame is missing, report its exact ID instead of inventing a replacement.

## 9. STYLE RECOVERY PROMPT — IF STITCH DRIFTS

The current screen has drifted from the approved Tutorial.com design system. Do not redesign the product. Match the approved B01 Home and the attached five original mockups. Restore the original logo, Inter typography, #F8FAFC background, white cards, #E2E8F0 borders, #2563EB primary blue, navy-to-teal hero gradient, 64px top bar, 240px sidebar, original shell navigation, card shapes, spacing and active-item styling. Follow the final scope PDF for functionality. Correct ONLY the requested screen and keep its exact frame ID/title. Do not add new features, screens, or navigation items.

## 10. IMPORTANT NOTES

- The attached original prompt pack below contains the detailed prompts for individual screens A01–K12, including all specified supporting states and scope references.
- The original pack states 95 screens total, 33 core screens, 11 groups, and 4 user roles. The group counts displayed in its introductory summary may not add up to 95; follow the actual detailed screen inventory and final scope PDF, and do not invent extra screens to force a count.
- The original pack uses some sample names that differ between sections. Follow the final scope and any approved project-specific naming decisions. If you have not confirmed a naming choice, keep names already present in the screen-specific prompt consistent across the product.
- Your five references are Chatbot, Home, Student-dash, Student-home, Students-profile. The old pack’s mention of “four old mockups” should not cause Stitch to ignore the fifth.

## 11. FULL ORIGINAL SCREEN PROMPT PACK — SCREEN-SPECIFIC PROMPTS

Tutorial.com · FYP · Stitch AI
Tutorial.com Stitch Prompt Pack
One master design prompt, then one prompt per screen. Every screen comes from Modules 1 to 11 of the final scope document, in the same theme as your four old mockups.

95
screens
33
core screens
11
groups
4
user roles
Master prompt
Screens
Authentication and registration
10
Home, explore, search and trending
5
Watching, interaction and history
12
Courses, enrollment and payment
9
AskTutor AI chat
4
Dashboards and notifications
5
Profile, settings and playlists
12
Tutor studio: upload and content management
16
Tutor monetization
4
Content Checker portal
6
Admin portal
12
After the screens
Storyboard flows
How to use this in Stitch
Open one Stitch project for the whole system. Paste the master prompt first and let it generate the Home screen. Check it against your old Home mockup before going on.
Then paste screens one at a time. The copy button adds a short style reminder in front of every screen so Stitch keeps the same sidebar, top bar and colors.
If Stitch drifts (new colors, a different sidebar), paste the master prompt again and re-run that screen.
Start with the screens marked Core. They are enough for a full storyboard if time is short.
What is in and out
Built from the scope document. Where your old prompt and the scope disagreed, I used your answers.

Left out: certificates, quizzes, assignments, streak (Future Scope FS-2, FS-3, FS-5, FS-6), Shorts, a separate Smart Summaries page, mobile app, live classes, offline downloads of videos, course ratings or reviews, a marketing landing page, social-login buttons.
Kept from your old prompt: free demo lesson on paid courses, intro video on every course, AskTutor remembering the learner's style, delete account, Student and Tutor dashboard switch.
Added only because the scope text needs them: a Report form (so Admin has complaints to handle), a Review Criteria page (the Content Checker sets the standards), tutor application approval (Admin manages registrations).
Defaults I chose, easy to change: prices in US dollars, email verification by a 6-digit code, payment methods shown as generic Card, Mobile wallet and Bank transfer, languages English, Urdu, Hindi, Bengali, Chinese.
Master prompt
Paste this first, once per Stitch project.

Design system, shell and rules
Copy master prompt
Design a desktop web application (1440 x 900 canvas, web only, no mobile layouts) called "Tutorial.com". It is a YouTube-style video platform for PROGRAMMING EDUCATION ONLY, with admin-verified courses, AI-assisted subtitles and an AI tutor chatbot named "AskTutor AI". It is a university final-year project, so every screen must look like one polished, professional, consistent product.

ROLES (one app): Student, Tutor (every tutor is also a student and can switch between a Student dashboard and a Tutor dashboard), Admin, Content Checker.

VISUAL STYLE (match the existing Tutorial.com mockups):
- Light theme, clean and airy, rounded corners, soft shadows. Page background #F8FAFC, cards white #FFFFFF, borders #E2E8F0.
- Primary blue #2563EB for buttons, links, active items and progress bars. Deep navy #1E3A8A. Teal #0E7490.
- Hero banners, profile covers and auth side panel: gradient left to right from navy #1E3A8A to teal #0E5A6E. Profile covers also carry a faint dot grid.
- AI accent (AskTutor cards, send button): gradient #0EA5E9 to #2563EB.
- Text: headings #0F172A, body #475569, muted #64748B.
- Status tints: blue #E8F0FE, green #DCFCE7 with #166534 text, orange #FFEDD5 with #9A3412 text, red #FEE2E2 with #991B1B text, grey #F1F5F9.
- Thumbnails are flat pastel placeholders (lavender, mint, blush, sky blue), never photos. Dark rounded duration badge bottom-right. A blue "FULL COURSE" badge top-left on courses.
- Font: Inter. H1 32 bold, H2 24 bold, H3 18 semibold, body 14, caption 12.
- Radius: cards 16, thumbnails 12, buttons and inputs 10, chips fully round. Outline icons, 20px, 1.75 stroke.
- Logo: dark navy rounded-square tile with a cyan brain-and-graduation-cap line icon, then "Tutorial.com" in bold blue #1D4ED8.

APP SHELLS (reuse exactly, never redesign):
1. STUDENT SHELL (all student and tutor-as-student screens). Top bar 64px white with bottom border: hamburger, logo; centered pill search field "Search for courses, videos, tutors..." with a "Search" segment on its right; right side: "+ Create" outlined button, notification bell with red dot, round gradient avatar with initials "BA". Left sidebar 240px white: Home, Explore, Dashboard; divider; group "You >" with Your Profile, Your Courses, History, Your Videos, Watch Later, Liked Videos; divider; label "AI FEATURES" with AskTutor AI Chat; divider; label "SUBSCRIPTIONS" with small tutor avatars and names. The active item is a light-blue #E8F0FE pill with blue text and icon.
2. TUTOR SHELL: same top bar. Sidebar: Tutor Dashboard, Content, Upload, Monetization, Earnings, Withdrawals, then a button "Switch to Student". Same styling and active state.
3. ADMIN SHELL: same top bar without the search field, with a small "Admin" badge next to the logo. Sidebar: Dashboard, Content Approvals, All Content, Users, Payments, Withdrawals, Reports, Complaints, System Settings.
4. CONTENT CHECKER SHELL: same as Admin with a "Content Checker" badge. Sidebar: Dashboard, Review Queue, Review Criteria, Reviewed History.
5. AUTH LAYOUT: split screen. Left 45%: navy to teal gradient panel with the logo, headline "Learn Smarter. Achieve More." and the line "AI-powered personalized learning and verified programming courses." Right 55%: white, centered 420px form card.

SHARED COMPONENTS: video card (16:9 thumbnail, round tutor avatar with initial, bold 2-line title, grey tutor name, views and age); course card (same plus FULL COURSE badge, lesson count, "Free" green chip or price chip); data tables with grey header row and hover rows; modals 480px wide, radius 16, dimmed overlay; toasts bottom-center; status chips: Draft grey, Pending Review orange, Approved green, Rejected red, Free green, Paid blue; progress bars blue on #E2E8F0.

CONTENT RULES: all sample content is about programming (Python, JavaScript, Web Dev, Data Science, AI & ML, Cyber Security, Cloud & DevOps). Category chips used everywhere: All, Programming, Python, JavaScript, Web Dev, Data Science, AI & ML, Cyber Security, Cloud & DevOps. Use these sample names consistently: student Babar Ali (BA, ID 232048, @babarali232048, Software Engineering Student); tutors Dr. Alan Smith, Tech Guru, CodeAcademy, AI Masters, Web Dev Pro, CyberSec Guru; courses "Complete Python Masterclass for Beginners", "Full Stack Web Development", "Cloud Computing 101", "Building Scalable Web Applications - Part 1", "Advanced CSS Layouts (Grid & Flexbox)", "Understanding Neural Networks in 20 Mins", "Ethical Hacking: Network Security Basics". Language pickers list: English, Urdu, Hindi, Bengali, Chinese. Prices in US dollars.

STRICT RULES: Design only the screen I describe. Do not add features, menu items, widgets, badges or sections that are not described. No certificates, quizzes, assignments, streaks, Shorts, course ratings, live classes or mobile layouts. Keep the same shell, spacing, colors and components on every screen.
Show Core screens only
Copy screen list for SRS
A. Authentication and registration
Module 1 User Management. Every user starts as a Student. Admin and Content Checker use the same login.

A01
Sign Up
Core
Guest
Copy prompt
AUTH LAYOUT. Right card title "Create your account" with the line "Join as a student. You can become a tutor later." Fields: Full name, Email, Password (show/hide eye and a 3-segment strength bar), Confirm password. Checkbox "I agree to the Terms and Privacy Policy". Full-width blue button "Create account". Under it: "Already have an account? Log in".
Scope: M1 FE-1

A02
Verify Email
Guest
Copy prompt
AUTH LAYOUT. Blue-tint circle with an envelope icon. Title "Verify your email". Text "We sent a 6-digit code to babar@example.com." Six separate large code boxes, the first one focused. Blue button "Verify email". Below: "Didn't get the code? Resend in 00:45" and a link "Change email".
Scope: M1 FE-6

A03
Login
Core
All roles
Copy prompt
AUTH LAYOUT. Title "Welcome back" and the line "Log in to continue learning." Fields: Email, Password with show/hide. A "Forgot password?" link aligned right under the password. Full-width blue button "Log in". An empty red inline error area above the button for "Incorrect email or password". Under it: "New to Tutorial.com? Create an account".
Scope: M1 FE-2, FE-4

A04
Forgot Password
Core
Guest
Copy prompt
AUTH LAYOUT. Lock-reset icon in a blue-tint circle. Title "Reset your password". Text "Enter your email and we will send you a reset link." Email field. Blue button "Send reset link". Link "Back to login" with a left arrow.
Scope: M1 FE-3

A05
Reset Link Sent
Guest
Copy prompt
AUTH LAYOUT. Envelope icon in a green-tint circle. Title "Check your email". Text "We sent a password reset link to babar@example.com. The link expires in 30 minutes." Outline button "Resend link". Link "Back to login".
Scope: M1 FE-3

A06
Set New Password
Guest
Copy prompt
AUTH LAYOUT. Title "Create a new password". Fields: New password, Confirm new password, both with show/hide. A requirements checklist below: "At least 8 characters" (checked), "One uppercase letter" (checked), "One number" (unchecked). Blue button "Update password".
Scope: M1 FE-3

A07
Password Updated
Guest
Copy prompt
AUTH LAYOUT. Large green check in a green-tint circle. Title "Password updated". Text "You can now log in with your new password." Blue button "Go to login".
Scope: M1 FE-3

A08
Log Out Confirmation
All roles
Copy prompt
STUDENT SHELL showing the Home page dimmed behind a 480px modal. Modal: round icon with a log-out arrow, title "Log out of Tutorial.com?", text "You will need to log in again to continue your courses.", buttons "Cancel" (outline) and "Log out" (blue).
Scope: M1 FE-5

A09
Become a Tutor (Registration)
Core
Student
Copy prompt
STUDENT SHELL. Centered 720px card. Title "Become a Tutor". Text "Register as a tutor to upload videos and create courses. Every course is reviewed by the Tutorial.com team before it is published." Form: round photo drop area "Upload profile picture", Professional headline, Subjects you teach (multi-select chips from the category list), Short bio (textarea, 300 characters counter). Checkbox "I agree to the Tutor guidelines and content quality standards". Blue button "Submit application".
Scope: M1 FE-1, FE-4

A10
Tutor Application Pending
Student
Copy prompt
STUDENT SHELL. Centered status card with an hourglass icon. Title "Application submitted". Text "The Tutorial.com team is reviewing your application. We will notify you when it is approved." A horizontal 3-step tracker: "Submitted" (done, green), "Under review" (current, blue), "Approved" (upcoming, grey). Button "Back to Home".
Scope: M1 FE-4

B. Home, explore, search and trending
Module 8 Search and Recommendation System.

B01
Home
Core
Student
Copy prompt
STUDENT SHELL, Home active. Recreate the existing Home mockup. Under the top bar, a category chip row (All active in black, then the category list). Hero banner navy to teal, radius 16: headline "Learn Smarter. Achieve More.", line "Experience the future of education with AI-powered personalized learning and interactive tutoring.", buttons "Explore Courses" (white) and "Try AskTutor AI" (translucent with AI icon). Then four content rows, each with a heading and a 4-column card grid: "Recommended for you" (first card FULL COURSE "Complete Python Masterclass for Beginners" 12:45:00, then the other sample videos), "Trending now", "Recently viewed", "Related courses based on your watch history".
Scope: M8 FE-2, FE-3, FE-5, FE-7

B02
Explore
Student
Copy prompt
STUDENT SHELL, Explore active. H1 "Explore". Section "Browse by category": 8 tiles in a 4x2 grid (icon in a tinted circle, category name, course count) for Python, JavaScript, Web Dev, Data Science, AI & ML, Cyber Security, Cloud & DevOps, Programming. Below, "Trending courses" (4 course cards) and "Trending videos" (4 video cards).
Scope: M8 FE-3, FE-4

B03
Search Results
Core
Student
Copy prompt
STUDENT SHELL. The search field contains "python for beginners". Result tabs: All (active), Videos, Courses, Tutors. A filter bar: Category dropdown, Type dropdown (Video, Course), Price dropdown (Free, Paid), and a "Clear filters" link. Results as a vertical list. Each row: 320px thumbnail with duration badge, title, tutor name, views and age, a two-line description, and a "Free" green chip or a price chip; courses carry the FULL COURSE badge. Show 5 rows. Pagination at the bottom.
Scope: M8 FE-1, FE-4, FE-6

B04
Search, No Results
Student
Copy prompt
STUDENT SHELL. The search field contains "xyzabc". Centered empty state with a magnifier illustration in a blue-tint circle, title "No results found", text "Check the spelling or try different keywords.", and a row of category chips under "Browse by category".
Scope: M8 FE-1

B05
Trending
Student
Copy prompt
STUDENT SHELL. H1 "Trending" with the line "What learners are watching right now." Category chip row. A 4-column grid of 12 video and course cards, each showing "128K views, 2 days ago" style metadata.
Scope: M8 FE-3

C. Watching, interaction and history
Modules 4, 6 and 7. The custom player, subtitle interaction, like, comment, share, playlists, history.

C01
Watch Page
Core
Student
Copy prompt
STUDENT SHELL with the sidebar collapsed to icons. Left column (about 70%): 16:9 custom video player, dark. Controls: play/pause, next, volume, time "14:20 / 45:20", a blue progress bar, a CC subtitles button, a language button "EN", settings gear, fullscreen. A dark translucent subtitle line sits above the controls: "Horizontal scaling means adding more machines to handle traffic." Under the player: title "Building Scalable Web Applications - Part 1", a chip "Part of: Full Stack Web Development"; tutor row (avatar, "Tech Guru" with a verified-tutor icon, "24.5K subscribers", blue "Subscribe" button); action row: Like with count, Share, Save, Download Notes, and a "..." menu. A description box with views and date. Under it a Comments header with count. Right column (about 30%): a compact AskTutor AI card (gradient, "Stuck on a concept? Select any subtitle text and ask AskTutor.") and a list of related videos (small thumbnail left, title, tutor, views).
Scope: M4 FE-1, FE-2, FE-3, FE-5; M7 FE-1

C02
Watch Page, Subtitle Selection
Core
Student
Copy prompt
Same layout as the Watch Page, but the video is PAUSED: a large translucent pause icon in the middle and a small toast "Video paused while you read the subtitles". The subtitle box is highlighted with a blue outline. The words "horizontal scaling" in the subtitle are selected with a blue highlight. A floating tooltip above the selection with the AI icon and the button "Ask AskTutor AI" and the caption 'Selected: "horizontal scaling"'.
Scope: M6 FE-4; M7 FE-1

C03
Watch Page, AskTutor Panel
Core
Student
Copy prompt
Same Watch Page, paused. The right column is replaced by a 400px AskTutor AI panel with a close button. Header: AI icon, "AskTutor AI", a context chip "Video: Building Scalable Web Applications". A quote card with a blue left border: 'Selected at 14:20: "horizontal scaling"'. Four suggested prompt chips: "Explain this simply", "Give an example", "Why is this important?", "Explain like I'm 5". One AI reply bubble that explains horizontal scaling with a blue timestamp link "14:20". At the bottom an input "Ask about this part of the video..." and a blue gradient send button.
Scope: M6 FE-2, FE-3, FE-4, FE-6

C04
Player Subtitle and Language Menu
Student
Copy prompt
Watch Page with a 280px settings popover open above the gear in the player. Rows: "Subtitles" with an On toggle, and "Subtitle language" which is expanded into a list: English (checked, tag "Auto-generated"), Urdu, Hindi, Bengali, Chinese (each with the small tag "Translated"). A footer line: "You can switch language anytime while the video plays."
Scope: M7 FE-1, FE-2, FE-5

C05
Comments
Student
Copy prompt
Watch Page scrolled to the comments area under the video. Header "128 Comments". Composer: round avatar BA, input "Add a comment...", buttons Cancel and Comment (blue). Four comments: avatar, name, age, text, a like button with count, and "Reply". One comment is by the tutor "Tech Guru" with a small blue "Tutor" badge; one comment shows a "View 2 replies" link; one reply is expanded and indented.
Scope: M4 FE-2

C06
Share Modal
All roles
Copy prompt
Watch Page dimmed with a 480px modal "Share". A row of round share targets: WhatsApp, Facebook, X, LinkedIn, Email. Below, a read-only field with the video link and a blue "Copy" button; show a small green "Link copied" confirmation.
Scope: M4 FE-2

C07
Save to Playlist Modal
Student
Copy prompt
Watch Page dimmed with a 360px modal "Save to...". Checkbox list: Watch Later (checked), Frontend Fundamentals, Python Practice. A link "+ Create new playlist" expanded into a name input and a visibility dropdown (Public, Private) with a blue "Create" button. Footer button "Done".
Scope: M4 FE-3

C08
Description and Downloadable Notes
Student
Copy prompt
Watch Page with the description box expanded under the video. Content: the tutor's description text, a "Chapters" list with blue timestamps, and a "Notes from the tutor" card listing 2 files: "Scaling-notes.pdf 1.2 MB" and "Lecture-3-slides.pdf 3.4 MB", each with a "Download" button.
Scope: M4 FE-5

C09
Report Content Modal
Student
Copy prompt
Watch Page dimmed with a 480px modal "Report this video". Radio list: "Not educational or off-topic", "Incorrect information", "Copyright issue", "Inappropriate content", "Other". A "Details" textarea. Buttons "Cancel" and "Submit report" (red).
Scope: Admin duty: deals with complaints

C10
Watch History
Student
Copy prompt
STUDENT SHELL, History active. H1 "Watch history". Rows grouped under "Today", "Yesterday", "Earlier this week". Each row: 240px thumbnail with a thin blue watched-progress bar, title, tutor, views, and an "X" remove button. A right-side panel with a button "Clear all watch history".
Scope: M4 FE-4; M8 FE-7

C11
Watch Later
Student
Copy prompt
STUDENT SHELL, Watch Later active. H1 "Watch Later" with the line "8 videos". Vertical list of rows (thumbnail, title, tutor, duration) each with a remove icon.
Scope: M4 FE-3

C12
Liked Videos
Student
Copy prompt
STUDENT SHELL, Liked Videos active. H1 "Liked Videos" with the line "14 videos". Same list pattern as Watch Later, each row with a filled blue thumbs-up icon to unlike.
Scope: M4 FE-2

D. Courses, enrollment and payment
Modules 5 and 10. Course pages, checkout, learning and progress.

D01
Course Detail, Paid
Core
Student
Copy prompt
STUDENT SHELL. Navy to teal hero strip: breadcrumb, FULL COURSE badge, title "Complete Python Masterclass for Beginners", a two-line description, tutor "Dr. Alan Smith", meta "48 lessons, 12h 45m, English, Beginner". Right sticky purchase card overlapping the hero: intro video thumbnail with a play button, price "$24.99", blue button "Buy now", outline button "Watch free demo lesson", and a list "This course includes: 48 video lessons, downloadable notes, AskTutor AI help". Main column: "What you will learn" (6 checklist bullets), "Course content" accordion (3 sections; lesson rows with a play icon, title and duration; the first lesson has a green "Free demo" chip, all others show a lock icon), "About the tutor" card with a "Subscribe" button, and "Related courses" (4 cards).
Scope: M5 FE-1; M10 FE-1

D02
Course Detail, Free
Student
Copy prompt
Same layout as Course Detail, Paid, for "Full Stack Web Development" by CodeAcademy. The purchase card shows a green "Free" chip instead of a price, the blue button "Enroll for free" and the intro video thumbnail captioned "Course intro". No lock icons: all lessons are open.
Scope: M5 FE-1

D03
Enrollment Success
Student
Copy prompt
Course Detail, Free dimmed behind a 480px modal. Green check icon, title "You're enrolled!", text "Full Stack Web Development is now in Your Courses." Buttons "Start learning" (blue) and "Go to Your Courses" (outline).
Scope: M5 FE-1

D04
Checkout
Core
Student
Copy prompt
STUDENT SHELL top bar only, no sidebar. Two columns. Left (60%): "Payment method" as three selectable cards: "Credit or debit card" (selected, expanded with Name on card, Card number, Expiry, CVV), "Mobile wallet", "Bank transfer"; a lock-icon note "Payments are processed securely." Right (40%): "Order summary" card with the course thumbnail, title, tutor, price $24.99, total $24.99, a full-width blue button "Pay $24.99".
Scope: M10 FE-1, FE-10

D05
Payment Successful
Student
Copy prompt
STUDENT SHELL top bar only. Centered card: large green check, title "Payment successful". A receipt table: Course, Amount $24.99, Date, Payment method, Transaction ID. Buttons "Start course" (blue) and "Go to Your Courses" (outline).
Scope: M10 FE-2, FE-3

D06
Payment Failed
Student
Copy prompt
STUDENT SHELL top bar only. Centered card: red alert icon in a red-tint circle, title "Payment failed", text "Your payment could not be processed. You were not charged." Buttons "Try again" (blue), "Choose another method" (outline), and a link "Back to course".
Scope: M10 FE-1

D07
Course Player
Core
Student
Copy prompt
STUDENT SHELL with the sidebar collapsed. Left (70%): the custom video player (same as the Watch Page), under it the lesson title "Module 3: Scaling Basics", tutor row, buttons "Mark as completed" (blue) and "Next lesson" (outline), and an AskTutor AI button. Right (30%): "Course content" panel. Top: course title and a progress bar "6 of 48 lessons completed, 12%". Below, accordion sections; lesson rows with a check-circle (green when completed, empty when not), title, duration; the current lesson is highlighted with a light-blue background.
Scope: M5 FE-2, FE-3

D08
Your Courses
Core
Student
Copy prompt
STUDENT SHELL, Your Courses active. H1 "Your Courses". Tabs: All, In progress, Completed. A 3-column grid of course cards in the dashboard-card style: colored icon tile, title, tutor, progress bar with "40% Complete" and a "View Course" link. Cards: Full Stack Web Development 40%, Cloud Computing 101 80%, Complete Python Masterclass for Beginners 100% shown with a green "Completed" chip.
Scope: M5 FE-2, FE-4

D09
Course Completed
Student
Copy prompt
Course Player where all lessons are checked. A green-tint banner above the player: "You've completed this course" with the line "48 of 48 lessons completed". Buttons "Review lessons" and "Explore related courses". The progress bar in the right panel is full green. Do not show a certificate.
Scope: M5 FE-3; M9 FE-5

E. AskTutor AI chat
Module 6 AI Chat and Smart Assistance.

E01
AskTutor AI Chat
Core
Student
Copy prompt
STUDENT SHELL, AskTutor AI Chat active. Recreate the existing AskTutor mockup. A 260px chat-history panel: button "New Chat", label TODAY with "Explain Horizontal Scaling" (active) and "Python List Comprehension", label PREVIOUS 7 DAYS with "Big O Notation basics" and "Help with CSS Grid layout". Main chat: header with the AI icon, "AskTutor AI", "Context: Building Scalable Web Apps" as a blue link, and on the right a dropdown "Reply in: English". A light-blue centered chip "I'm synced with your current video. Ask me anything about the lesson!". User bubble with avatar BA: "Can you explain what the tutor meant at 14:20 regarding horizontal scaling?". AI reply with the blue timestamp "14:20", bold "horizontal scaling", a "Real-World Analogy" callout (Vertical Scaling is upgrading your car's engine; Horizontal Scaling is buying 5 more cars). Under the reply: thumbs-up, thumbs-down and copy icons. Suggested chips: "Explain in simple words", "Give an example", "Suggest related resources", "Explain like I'm 5". Input "Ask the AI anything about this lesson..." with a blue gradient send button. Footer text "AskTutor AI can make mistakes. Consider verifying important academic information."
Scope: M6 FE-1 to FE-9

E02
AskTutor, New Chat
Student
Copy prompt
Same layout as AskTutor AI Chat with an empty conversation. Centered AI icon, title "How can I help you learn today?", a context selector "Context: General learning". A 2x2 grid of prompt cards: "Explain a concept in my own style", "Find videos and courses on a topic", "Recommend what to learn next", "Clear a doubt from my current course". Input bar at the bottom.
Scope: M6 FE-1, FE-2

E03
AskTutor, Recommended Resources
Student
Copy prompt
Same layout as AskTutor AI Chat. The user asked "Where can I learn more about Python decorators?". The AI reply is short, followed by a "Recommended resources" block with two rows of cards. "On Tutorial.com": 2 compact video/course cards with thumbnail, title, tutor, duration and a "Watch" button. "From the web": 2 link rows with a link icon, page title, domain (docs.python.org, realpython.com) and an "Open" button. Thumbs-up and thumbs-down under the reply.
Scope: M6 FE-5

E04
AskTutor, Learning Style Memory
Student
Copy prompt
AskTutor AI Chat with a 380px slide-over panel on the right: "Your learning style". Text "AskTutor adapts its explanations to how you learn." Sections: "Explanation style" chips (Simple analogies selected, Step by step, Code first, Short and concise), "Level" segmented control (Beginner selected, Intermediate, Advanced), "Reply language" dropdown. Then "What AskTutor remembers" list with 3 items (for example "Prefers real-world analogies") each with a remove "x". A toggle "Remember my learning style" On, and a red outline button "Reset memory".
Scope: M6 FE-3, FE-6, FE-9 (learning agent)

F. Dashboards and notifications
Module 9.

F01
Student Dashboard
Core
Student
Copy prompt
STUDENT SHELL, Dashboard active. Recreate the existing Student Dashboard. Profile card: avatar BA, "Babar Ali", "ID: 232048 - Student", tinted chips "2 Active Courses" (blue) and "1 Completed Course" (green), buttons "Edit Profile" and "View Public Profile". "Continue Learning" card: thumbnail, "Building Scalable Web Applications - Part 1", "Tech Guru - Module 3 of Full Stack Course", blue progress bar 60%. "My Courses": two cards (Full Stack Web Development 40%, Cloud Computing 101 80%) with a "View Course" link. Right column: "Course Completion Statistics" card with a donut chart (1 completed, 2 in progress) and legend; "Recently Viewed" list of 3 rows; and at the bottom the blue gradient "Stuck on a topic?" AI card with a button "Ask AskTutor". No quizzes, assignments, certificates or streaks.
Scope: M9 FE-1, FE-4, FE-5; M5 FE-2

F02
Tutor Dashboard (Analytics)
Core
Tutor
Copy prompt
TUTOR SHELL, Tutor Dashboard active. Header "Tutor Dashboard" with a segmented switch "Student | Tutor" (Tutor active) at the right. KPI row of 4 cards: Total views 3,420, Subscribers 1,280, Total earnings $482.50, Published content 14. A line chart "Views, last 28 days" in blue. A bar chart "Engagement" (likes, comments, shares) in blue and teal. A table "Top content" (title, views, likes, comments). A card "Content status" with counts Approved 12, Pending Review 2, Rejected 1 as chips. A card "Monetization progress" with a bar "3,420 / 5,000 views" and a link "View details".
Scope: M9 FE-2; M10 FE-4, FE-5

F03
Avatar Menu, Dashboard Switch
Tutor
Copy prompt
STUDENT SHELL Home dimmed slightly, with a 320px dropdown open under the avatar. Header: avatar BA, "Babar Ali", "@babarali232048", two small chips "Student" and "Tutor". A segmented control "Switch dashboard: Student | Tutor". Menu items with icons: Your Profile, Settings, Account Activity, Log out (red).
Scope: M9 FE-2, FE-4

F04
Notifications Dropdown
All roles
Copy prompt
STUDENT SHELL with a 380px dropdown under the bell. Header "Notifications" and a link "Mark all as read". Five items with an icon tile, text, time and a blue dot for unread: "Your course 'Python Basics' was approved", "Your course 'React Hooks' needs changes", "New video from Tech Guru", "Your withdrawal request was approved", "Welcome to Tutorial.com". Footer link "View all notifications".
Scope: M9 FE-3; M3 FE-7

F05
Notifications Page
All roles
Copy prompt
STUDENT SHELL. H1 "Notifications". Tabs All and Unread. Filter chips: All, Content status, Updates, Payments. Rows grouped by "Today" and "Earlier"; each row has an icon tile, bold title, one-line text, time, unread dot and a "..." menu. A link "Notification settings" at the top right.
Scope: M9 FE-3, FE-6

G. Profile, settings and playlists
Module 2 Profile and Account Settings.

G01
Your Profile, Home Tab
Core
Student
Copy prompt
STUDENT SHELL, Your Profile active. Recreate the existing profile mockup: full-width navy to teal cover with a faint dot grid; large avatar BA with a white ring overlapping the cover; name "Babar Ali"; "@babarali232048 - Software Engineering Student"; bio "Passionate about web development and artificial intelligence. Currently building stuff."; a black "Share Profile" pill and an outline "Edit Profile" button. Tabs: Home (active), Playlists, About. Home content: "Saved Tutorials - Web Dev" with three playlist cards (pastel thumbnail, a dark right panel showing "12" and a list icon, titles Frontend Fundamentals 1, 2, 3), then "Recently viewed" row. No Certificates tab.
Scope: M2 FE-1, FE-5

G02
Profile, Playlists Tab
Student
Copy prompt
Your Profile with the Playlists tab active. A grid of 6 playlist cards in the same style (dark right panel with count) plus a dashed "+ New playlist" card. Private playlists show a small lock icon.
Scope: M4 FE-3

G03
Profile, About Tab
Student
Copy prompt
Your Profile with the About tab active. Card with: Bio, Joined "August 2023", Learning interests (chips: Web Dev, AI & ML, Python), Preferred language "English", Subtitle language "Urdu".
Scope: M2 FE-1, FE-2

G04
Edit Profile
Core
All roles
Copy prompt
STUDENT SHELL. Title "Edit profile". Left: large avatar BA with a camera overlay, buttons "Upload new picture" and "Remove". Right form: Full name, Username, Headline, Bio (textarea with counter), Email (read-only with a lock icon). Buttons "Cancel" and "Save changes" (blue).
Scope: M2 FE-2, FE-5

G05
Settings, Account
All roles
Copy prompt
STUDENT SHELL. Title "Settings". A 220px vertical settings menu: Account (active), Preferences, Privacy, Notifications, Activity History. Content cards: "Email" (current email and a "Change" button), "Change password" (Current, New, Confirm fields and "Update password"), and a red-outlined "Danger zone" card with the text "Delete your account and all your data." and a red outline button "Delete account".
Scope: M2 FE-4

G06
Settings, Preferences
Core
All roles
Copy prompt
Settings layout with Preferences active. Fields: "Interface language" dropdown (English, Urdu, Hindi, Bengali, Chinese), "Preferred subtitle language" dropdown, "Learning interests" multi-select chips (the category list), "Preferred level" segmented control (Beginner, Intermediate, Advanced). Button "Save preferences".
Scope: M2 FE-2, FE-3; M7 FE-2

G07
Settings, Privacy
All roles
Copy prompt
Settings layout with Privacy active. Toggle rows with a title and a helper line: "Public profile" (On), "Show my saved playlists on my profile" (On), "Show my enrolled courses on my profile" (Off), "Show my liked videos" (Off). Button "Save privacy settings".
Scope: M2 FE-6

G08
Settings, Notifications
All roles
Copy prompt
Settings layout with Notifications active. A table with two toggle columns "In-app" and "Email" and rows: Content status updates, New videos from subscribed tutors, Recommendations, Payments and earnings, Platform updates. Button "Save notification settings".
Scope: M9 FE-6

G09
Account Activity History
All roles
Copy prompt
Settings layout with Activity History active. Filters: activity type dropdown and a date-range picker. Table columns: Date and time, Activity, Device and browser, Location. Rows: "Logged in", "Password changed", "Enrolled in Full Stack Web Development", "Profile updated", "Logged out". Pagination.
Scope: M2 FE-7

G10
Playlist Detail
Student
Copy prompt
STUDENT SHELL. Left 320px card with a large pastel playlist cover, title "Frontend Fundamentals", "12 videos - Public", buttons "Edit" and "Delete". Right: ordered list of 12 video rows with drag handle, thumbnail, title, tutor, duration and a remove icon.
Scope: M4 FE-3

G11
Tutor Public Profile
All roles
Copy prompt
STUDENT SHELL. Same profile layout as Your Profile. Name "Tech Guru" with a verified-tutor icon, "@techguru - 24.5K subscribers - 18 courses", bio, and a blue "Subscribe" button (alongside a "Subscribed" state shown in grey). Tabs: Home (active), Videos, Courses, Playlists, About. Home: a "Featured course" wide card, "Latest videos" row and "Courses" grid.
Scope: M2 FE-1; M4 (subscribe)

G12
Delete Account Confirmation
All roles
Copy prompt
Settings, Account dimmed behind a 480px modal. Red warning icon, title "Delete your account?", text "This permanently deletes your profile, enrollments, playlists and watch history. This cannot be undone.", an input "Type DELETE to confirm", buttons "Cancel" and "Delete account" (red, disabled until DELETE is typed).
Scope: M2 FE-4

H. Tutor studio: upload and content management
Module 3 Content Upload and Management, tutor side.

H01
Create Menu (Tutor)
Tutor
Copy prompt
STUDENT SHELL Home with a 300px dropdown under "+ Create". Two items with icon tiles: "Upload video - Add a single educational video" and "Create course - Build a structured course with lessons".
Scope: M3 FE-1

H02
Upload Video, Step 1 File
Core
Tutor
Copy prompt
TUTOR SHELL, Content active. A 4-step stepper: 1 Upload (current), 2 Details, 3 Subtitles and Notes, 4 Review. A large dashed drop zone with an upload icon, "Drag and drop your video here", "or" and a "Select file" button, and the small text "MP4, MOV or WebM. Recorded videos only." Below, an uploaded file row "scaling-lecture-3.mp4, 482 MB" with a blue progress bar "Uploading 64%" and a cancel icon. Button "Next" disabled until the upload finishes.
Scope: M3 FE-1

H03
Upload Video, Step 2 Details
Core
Tutor
Copy prompt
TUTOR SHELL. Stepper at step 2. Left form: Title, Description (textarea with the helper "Add notes, links and chapter timestamps"), Subject dropdown (the category list), Tags input with chips, Video language dropdown, Thumbnail picker (3 auto-generated options with one selected, plus an "Upload" tile). Right: a sticky preview card with a video thumbnail, file name and size. Buttons "Back" and "Next".
Scope: M3 FE-1, FE-9

H04
Upload Video, Step 3 Subtitles and Notes
Tutor
Copy prompt
TUTOR SHELL. Stepper at step 3. Card "Subtitles": toggle "Generate subtitles automatically" On; a list of languages with checkboxes and status chips: English (Auto-generated, Ready, green), Urdu (Translating, orange with a small progress), Hindi, Bengali, Chinese (Queued, grey). A link "Upload your own subtitle file (.srt or .vtt)". Card "Notes for students": a drop zone "Attach PDF notes" and an uploaded file row "Scaling-notes.pdf 1.2 MB" with a remove icon. Buttons "Back" and "Next".
Scope: M7 FE-1, FE-3, FE-4; M4 FE-5

H05
Upload Video, Step 4 Review and Submit
Tutor
Copy prompt
TUTOR SHELL. Stepper at step 4. A summary card of the video: thumbnail, title, subject, language, subtitle languages, attached notes. A checklist with green ticks: "Video uploaded", "Details complete", "Subtitles ready", "Notes attached". A blue-tint banner "Your content is reviewed by the Tutorial.com team before it is published." Buttons "Back", "Save draft" (outline) and "Submit for review" (blue).
Scope: M3 FE-1, FE-2

H06
Create Course, Details
Core
Tutor
Copy prompt
TUTOR SHELL. A 3-step stepper: 1 Details (current), 2 Curriculum, 3 Review. Form: Course title, Description, Subject dropdown, Level (Beginner, Intermediate, Advanced), Language, Course thumbnail upload, "Intro video" upload (required, with a helper "Every course needs an intro video"), and "Pricing" segmented control Free / Paid with a price input "$" shown when Paid is selected and the helper "Paid courses show one free demo lesson to students." Buttons "Save draft" and "Continue".
Scope: M3 FE-1, FE-9, FE-10; M10 FE-1

H07
Course Curriculum Builder
Core
Tutor
Copy prompt
TUTOR SHELL. Stepper at step 2. Left (60%): section cards "Section 1: Introduction", "Section 2: Core Concepts", each with lesson rows (drag handle, title, duration, an "Uploaded" green chip, edit and delete icons). One lesson in Section 1 has a "Free demo" toggle turned On. Buttons "+ Add lesson" and "+ Add section". Right (40%): "Lesson editor" panel: Lesson title, Upload video, Attach notes, Subtitles status, and a toggle "Make this the free demo lesson". Buttons "Back" and "Continue".
Scope: M3 FE-10; M5

H08
Create Course, Review and Submit
Tutor
Copy prompt
TUTOR SHELL. Stepper at step 3. Left: course preview card (thumbnail, title, price chip, intro video) and a compact curriculum tree. Right: "Before you submit" checklist with ticks: "Thumbnail added", "Intro video added", "At least 1 lesson", "Description complete", "Pricing set". A blue-tint banner "Your course is reviewed by the Tutorial.com team and a Content Checker before it is published. This can take a few days." Buttons "Back", "Save draft" and "Submit for approval" (blue).
Scope: M3 FE-1, FE-2

H09
Submitted for Review
Tutor
Copy prompt
TUTOR SHELL. Centered card with a green check. Title "Submitted for review". Text "We will notify you when there is a decision." A vertical 4-step timeline: "Submitted" (done), "Admin forwards to a Content Checker" (current), "Content review", "Decision". Buttons "Go to Content" (blue) and "Upload another".
Scope: M3 FE-2, FE-7

H10
Content Manager
Core
Tutor
Copy prompt
TUTOR SHELL, Content active. H1 "Content". Tabs: Videos, Courses (active). Status filter chips: All, Draft, Pending Review, Approved, Rejected, and a search field. A table: thumbnail and title, Type chip (Free or Paid), Status chip, Views, Likes, Comments, Date, and a "..." menu. The menu is open on one row with Edit, View feedback, Delete (red). Include one row of each status.
Scope: M3 FE-5, FE-8, FE-10

H11
Edit Video
Tutor
Copy prompt
TUTOR SHELL. Title "Edit video" with a status chip. Tabs: Details, Subtitles, Notes. Details tab shown with the same form as Upload Step 2, pre-filled. Buttons "Discard changes" and "Save changes" (blue).
Scope: M3 FE-8

H12
Edit Course
Tutor
Copy prompt
TUTOR SHELL. Title "Edit course" with a status chip "Approved". Tabs: Details, Curriculum. Show the Curriculum tab using the Course Curriculum Builder layout, pre-filled with 2 sections of lessons. Buttons "Discard changes" and "Save changes" (blue).
Scope: M3 FE-8, FE-10

H13
Review Feedback (Rejected)
Core
Tutor
Copy prompt
TUTOR SHELL. Title "React Hooks Essentials" with a red "Rejected" chip. A red-tint banner "Changes requested". A card "Content Checker feedback": checker name and avatar, date, and a paragraph of comments. A checklist of the review criteria with green passed and red failed items (for example "Audio and video quality is clear" passed, "Explanations are accurate" failed). Buttons "Edit course" (blue) and "Resubmit for review" (outline).
Scope: M3 FE-4, FE-7

H14
Delete Content Confirmation
Tutor
Copy prompt
Content Manager dimmed behind a 480px modal. Red trash icon, title "Delete this course?", text "This removes the course and its lessons from Tutorial.com. This cannot be undone.", buttons "Cancel" and "Delete course" (red).
Scope: M3 FE-10

H15
Your Videos, Not a Tutor Yet
Student
Copy prompt
STUDENT SHELL, Your Videos active. Centered empty state: video icon in a blue-tint circle, title "You haven't uploaded anything yet", text "Register as a tutor to upload videos and create courses.", blue button "Become a Tutor".
Scope: M3 FE-1; M1 FE-4

H16
Tutor Registration Required
Student
Copy prompt
STUDENT SHELL Home dimmed behind a 480px modal. Icon, title "Register as a tutor first", text "Only registered tutors can upload videos or create courses.", buttons "Cancel" and "Become a Tutor" (blue).
Scope: M1 FE-4; M3 FE-1

I. Tutor monetization
Module 10 Payment and Monetization, tutor side.

I01
Monetization Overview
Tutor
Copy prompt
TUTOR SHELL, Monetization active. A large card with a progress ring "3,420 / 5,000 views" (68%), an orange chip "Not yet eligible" and the text "You become eligible for monetization after 5,000 views." Below, three small stat cards: Views this month, Likes and comments, Subscribers. A card "How your earnings are calculated" with 3 bullets: course sales, views, engagement.
Scope: M10 FE-4, FE-5, FE-6

I02
Earnings
Core
Tutor
Copy prompt
TUTOR SHELL, Earnings active. KPI cards: Total earnings $482.50, Available balance $310.00, Pending $72.50, Withdrawn $100.00. A blue line chart "Earnings, last 6 months". A table "Earnings by course" (course, sales, views, engagement, tutor share, earnings). A table "Payment history" (date, description, amount, status chip). A blue button "Request withdrawal" at the top right.
Scope: M10 FE-3, FE-6, FE-7

I03
Request Withdrawal
Core
Tutor
Copy prompt
Earnings dimmed behind a 480px modal "Request withdrawal". Text "Available balance: $310.00". Fields: Amount, Payout method dropdown (Bank account, Mobile wallet), Account title, Account number. A blue-tint note "Withdrawal requests are verified by the admin before payout." Buttons "Cancel" and "Submit request" (blue).
Scope: M10 FE-8

I04
Withdrawal History
Tutor
Copy prompt
TUTOR SHELL, Withdrawals active. H1 "Withdrawals". A table: Request ID, Date, Amount, Method, Status chip (Pending orange, Approved green, Rejected red). Four sample rows. A "Request withdrawal" button at the top right.
Scope: M10 FE-7, FE-8, FE-9

J. Content Checker portal
Module 3, content checker side.

J01
Checker Dashboard
Content Checker
Copy prompt
CONTENT CHECKER SHELL, Dashboard active. 4 KPI cards: Assigned to me, In review, Approved this month, Rejected this month. A card "Awaiting review" listing 4 items (title, tutor, submitted date, "Review" button). A card "Recent decisions" with 4 rows and outcome chips.
Scope: M3 FE-3, FE-4

J02
Review Queue
Core
Content Checker
Copy prompt
CONTENT CHECKER SHELL, Review Queue active. H1 "Review Queue". Filters: Subject dropdown, Status chips (All, New, In review). Table: content title and thumbnail, Tutor, Subject, Type (Course or Video), Forwarded by admin (date), Status chip, and a blue "Review" button. 6 rows.
Scope: M3 FE-3

J03
Content Review (Course)
Core
Content Checker
Copy prompt
CONTENT CHECKER SHELL. Header: course title, tutor, subject, Free or Paid chip, lesson count. Left (65%): a video player with the course curriculum list under it (click a lesson to watch). Right (35%) sticky "Review panel": "Quality criteria" list where each criterion has Pass and Fail toggle buttons (for example "Educational and programming related", "Audio and video quality is clear", "Explanations are accurate", "Course is well structured", "Subtitles are accurate"); a required "Comments for admin" textarea; buttons "Reject" (red outline) and "Approve" (blue).
Scope: M3 FE-3, FE-4

J04
Review Criteria
Content Checker
Copy prompt
CONTENT CHECKER SHELL, Review Criteria active. H1 "Review Criteria" with the line "These standards are used when you review content." An editable list of 5 criteria rows (drag handle, text, active toggle, delete icon) and a "+ Add criterion" button. Button "Save criteria".
Scope: M3 FE-3; Checker duty: set rules

J05
Decision Confirmation
Content Checker
Copy prompt
Content Review dimmed behind a 480px modal "Reject this course?" (alternate title "Approve this course?"). It shows the course name, a summary of the failed criteria and the comment text, and the line "Your decision and comments will be sent to the Admin." Buttons "Cancel" and "Confirm rejection" (red).
Scope: M3 FE-4

J06
Reviewed History
Content Checker
Copy prompt
CONTENT CHECKER SHELL, Reviewed History active. Table: Content, Tutor, Reviewed on, Outcome chip (Approved green, Rejected red), Comment excerpt, and a "View" link. Date filter and search field.
Scope: M3 FE-4

K. Admin portal
Modules 1, 3, 10 and 11, plus the Admin duties in the scope text.

K01
Admin Dashboard
Admin
Copy prompt
ADMIN SHELL, Dashboard active. KPI row: Total users, Active tutors, Pending approvals, Pending withdrawals. Charts: "New registrations" line chart and "Platform views" bar chart. A card "Needs attention" with 4 rows (tutor applications, content awaiting forwarding, open complaints, withdrawal requests), each with a count chip and an arrow. A "Recent activity" list.
Scope: Admin duties; M11

K02
Content Approvals
Core
Admin
Copy prompt
ADMIN SHELL, Content Approvals active. Tabs: Awaiting forwarding (active), With Content Checker, Decision received. Table: content title, Tutor, Type, Subject, Submitted date, Status chip, actions "View" and a blue "Forward to Content Checker" button.
Scope: M3 FE-2

K03
Forward to Content Checker
Admin
Copy prompt
Content Approvals dimmed behind a 480px modal "Forward to Content Checker". Content summary line, a "Content Checker" dropdown with entries showing name and subject specialty (for example "Ahsan Raza - Python"), a Note textarea. Buttons "Cancel" and "Forward" (blue).
Scope: M3 FE-2

K04
All Content and Status
Core
Admin
Copy prompt
ADMIN SHELL, All Content active. A table: title, Tutor, Type, Status chip (Pending, With checker, Approved, Rejected, Published), Checker decision, Date, and "..." menu with Update status and Delete content (red). On the right a 420px detail drawer for one item: "Checker decision: Approved" with the checker's comment, and buttons "Publish" (blue) and "Return to tutor with comments" (outline).
Scope: M3 FE-5, FE-6

K05
Users Management
Core
Admin
Copy prompt
ADMIN SHELL, Users active. Tabs: Students, Tutors, Tutor Applications (active, with a count badge). Search and status filter. Table: avatar and name, Email, Joined, Status chip (Active, Suspended, Pending), and actions: "View", "Approve" (blue) and "Reject" for applications; for other tabs "Suspend" and "Remove". Show 6 rows.
Scope: Admin duties: manage registrations; M1 FE-4

K06
User Detail
Admin
Copy prompt
ADMIN SHELL. Back link "Users". Header card: avatar, name, email, role chips, status chip, joined date. Stat cards: Videos watched, Courses enrolled (or Courses published for a tutor). An activity timeline list. Buttons "Suspend user" (outline red) and "Remove user" (red).
Scope: Admin duties: suspend or remove users

K07
Suspend or Remove User
Admin
Copy prompt
User Detail dimmed behind a 480px modal "Suspend this user?". A "Reason" dropdown (Suspicious activity, Non-serious activity, Policy violation), a Note textarea, and the line "The user will be notified." Buttons "Cancel" and "Suspend user" (red).
Scope: Admin duties

K08
Payments
Admin
Copy prompt
ADMIN SHELL, Payments active. KPI cards: Total received, This month, Failed payments. Table: Transaction ID, Student, Course, Amount, Method, Date, Status chip (Successful green, Failed red), Tutor share, Platform share. Date filter and search.
Scope: M10 FE-2, FE-3

K09
Withdrawal Requests
Core
Admin
Copy prompt
ADMIN SHELL, Withdrawals active. Tabs: Pending (active), Approved, Rejected. Table: Tutor, Amount, Method, Requested on, "Balance verified" indicator (green tick), Status chip, and buttons "Approve" (blue) and "Reject" (outline). A right-side detail drawer for one request showing the tutor's earnings summary and payout details.
Scope: M10 FE-9

K10
Reports and Activity
Admin
Copy prompt
ADMIN SHELL, Reports active. A date-range picker. A 2x2 grid of charts: User activity, Content uploads, Platform views, Revenue. Below, an "Activity log" table: time, user, role, action.
Scope: Admin duties: oversees activity and reports

K11
Complaints
Admin
Copy prompt
ADMIN SHELL, Complaints active. Status chips: All, Open, In review, Resolved. Table: Complaint ID, Reported by, Against (video, course or user), Reason, Date, Status chip. A right drawer for one complaint with the details and buttons "Remove content" (red outline), "Suspend user" (outline) and "Mark resolved" (blue).
Scope: Admin duties: deals with complaints

K12
System Settings
Admin
Copy prompt
ADMIN SHELL, System Settings active. Four cards: "General" (platform name, supported subtitle languages as toggles for English, Urdu, Hindi, Bengali, Chinese); "Monetization" (view threshold 5,000, tutor revenue share %); "Security" (session timeout, password minimum length); "Backup and recovery" (last backup date, buttons "Run backup now" and "Restore from backup"). Button "Save settings".
Scope: Admin duties: system settings, security; M11 FE-6

Storyboard flows
Screen sequences to use as storyboard strips in the SRS.

Student onboarding
A01
→
A02
→
A03
→
B01
Sign Up → Verify Email → Login → Home
Password recovery
A03
→
A04
→
A05
→
A06
→
A07
→
A03
Login → Forgot Password → Reset Link Sent → Set New Password → Password Updated → Login
Learn with AskTutor
B01
→
C01
→
C02
→
C03
→
E01
Home → Watch Page → Watch Page, Subtitle Selection → Watch Page, AskTutor Panel → AskTutor AI Chat
Enroll in a free course
B03
→
D02
→
D03
→
D07
→
D09
Search Results → Course Detail, Free → Enrollment Success → Course Player → Course Completed
Buy a paid course
B01
→
D01
→
D04
→
D05
→
D07
Home → Course Detail, Paid → Checkout → Payment Successful → Course Player
Payment failure
D01
→
D04
→
D06
→
D04
Course Detail, Paid → Checkout → Payment Failed → Checkout
Become a tutor
H16
→
A09
→
A10
→
K05
→
H01
Tutor Registration Required → Become a Tutor (Registration) → Tutor Application Pending → Users Management → Create Menu (Tutor)
Publish a course
H06
→
H07
→
H08
→
H09
→
K02
→
K03
→
J02
→
J03
→
J05
→
K04
→
F04
→
H10
Create Course, Details → Course Curriculum Builder → Create Course, Review and Submit → Submitted for Review → Content Approvals → Forward to Content Checker → Review Queue → Content Review (Course) → Decision Confirmation → All Content and Status → Notifications Dropdown → Content Manager
Rejected course resubmitted
H10
→
H13
→
H12
→
H08
→
H09
Content Manager → Review Feedback (Rejected) → Edit Course → Create Course, Review and Submit → Submitted for Review
Tutor earnings and withdrawal
F02
→
I01
→
I02
→
I03
→
K09
→
I04
Tutor Dashboard (Analytics) → Monetization Overview → Earnings → Request Withdrawal → Withdrawal Requests → Withdrawal History
Complaint handling
C09
→
K11
→
K06
→
K07
Report Content Modal → Complaints → User Detail → Suspend or Remove User
