---
name: Academic Precision
colors:
  surface: '#f8f9ff'
  surface-dim: '#cbdbf5'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e5eeff'
  surface-container-high: '#dce9ff'
  surface-container-highest: '#d3e4fe'
  on-surface: '#0b1c30'
  on-surface-variant: '#434655'
  inverse-surface: '#213145'
  inverse-on-surface: '#eaf1ff'
  outline: '#737686'
  outline-variant: '#c3c6d7'
  surface-tint: '#0053db'
  primary: '#004ac6'
  on-primary: '#ffffff'
  primary-container: '#2563eb'
  on-primary-container: '#eeefff'
  inverse-primary: '#b4c5ff'
  secondary: '#4059aa'
  on-secondary: '#ffffff'
  secondary-container: '#8fa7fe'
  on-secondary-container: '#1d3989'
  tertiary: '#005c74'
  on-tertiary: '#ffffff'
  tertiary-container: '#137692'
  on-tertiary-container: '#dcf4ff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dbe1ff'
  primary-fixed-dim: '#b4c5ff'
  on-primary-fixed: '#00174b'
  on-primary-fixed-variant: '#003ea8'
  secondary-fixed: '#dce1ff'
  secondary-fixed-dim: '#b6c4ff'
  on-secondary-fixed: '#00164e'
  on-secondary-fixed-variant: '#264191'
  tertiary-fixed: '#b9eaff'
  tertiary-fixed-dim: '#81d1f0'
  on-tertiary-fixed: '#001f29'
  on-tertiary-fixed-variant: '#004d62'
  background: '#f8f9ff'
  on-background: '#0b1c30'
  surface-variant: '#d3e4fe'
  page-bg: '#F8FAFC'
  surface-card: '#FFFFFF'
  border-subtle: '#E2E8F0'
  brand-logo: '#1D4ED8'
  deep-teal: '#0E5A6E'
  ai-sky: '#0EA5E9'
  text-heading: '#0F172A'
  text-body: '#475569'
  status-info-bg: '#E8F0FE'
  status-info-text: '#2563EB'
  status-success-bg: '#DCFCE7'
  status-success-text: '#166534'
  status-warning-bg: '#FFEDD5'
  status-warning-text: '#9A3412'
  status-danger-bg: '#FEE2E2'
  status-danger-text: '#991B1B'
  status-draft-bg: '#F1F5F9'
  status-draft-text: '#475569'
typography:
  display-hero:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
  headline-lg:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
  headline-md:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  headline-sm:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 26px
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-md-medium:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  body-md-bold:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '700'
    lineHeight: 20px
  caption-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
  caption-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.025em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.5rem
  margin: 1.5rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

This design system blends modern technical SaaS efficiency with structured academic pedagogy. Tailored for software engineers, aspiring developers, and tech educators, the aesthetic avoids distracting visual clutter in favor of crisp content hierarchy, functional metadata, and fluid navigation inspired by desktop video platforms.

The design movement combines **Minimalism** with **Modern Corporate SaaS**:
- **Clarity over ornament:** Soft neutral page canvas (`#F8FAFC`) with pure white structured cards (`#FFFFFF`) framed by precise 1px borders (`#E2E8F0`).
- **Technical authority:** Deep navy foundation paired with an intelligent electric blue accent, complemented by teal and sky-blue gradients signaling AI augmentation.
- **Airy density:** YouTube-style persistent application shells (header and collapsible sidebar) providing rapid contextual switching between video lecture feeds, curriculum management, and AI tutoring workflows.

## Colors

The color system structures contrast across application shells, video consumption states, and AI copilots:
- **Primary (`#2563EB`)**: Drives interactive focus, primary actions, active navigation items, real-time video progress fills, and highlighted transcript segments.
- **Secondary (`#1E3A8A`)**: An authoritative dark navy serving as the core anchor for hero banners, brand marks, and dark-panel authentication screens.
- **Tertiary (`#0E7490`) & Deep Teal (`#0E5A6E`)**: Pairs with navy in a 45-degree linear gradient (`#1E3A8A` to `#0E5A6E`) across hero headers and profile covers.
- **AI Signature (`#0EA5E9` to `#2563EB`)**: Reserved strictly for the AskTutor AI feature set, copilot message bubbles, contextual popups, and the AI send trigger.
- **Semantic Badges**: Paired tinted backgrounds and deep text values (`#DCFCE7`/`#166534` for free/approved, `#FFEDD5`/`#9A3412` for pending reviews, and `#FEE2E2`/`#991B1B` for alerts and destructive flows).
- **Pastel Media Placeholders**: Fallback thumbnail states utilize soft desaturated tones (lavender, mint, muted blush, sky) to preserve high legibility of overplayed video duration badges.

## Typography

Typography relies on **Inter** across all UI tiers. The typographic scale enforces rapid parsing of information:
- **Headings (`#0F172A`)**: Rendered with strong weights (`600` and `700`) to demarcate page scopes, course modules, and modal titles.
- **Video Card Titles**: Clamped to a strict 2-line maximum using `body-md-bold` (14px/20px) to maintain aligned card heights across grid layouts.
- **Body & Prompts (`#475569`)**: Uses `body-md` (14px) for descriptions, curriculum outlines, and AI responses.
- **Metadata & Indicators (`#64748B`)**: `caption-md` (12px) handles subscriber counts, view totals, video publish recency, and character counters.
- **Overlay Chips & Duration**: White text on dark translucent pill overlays using `caption-sm` (11px, Semibold) positioned in the bottom-right of video cards.

## Layout & Spacing

The layout is built for high-density desktop productivity targeted at `1440px × 900px` viewports:
- **Application Shell**:
  - Fixed Top Header: `64px` height, spanning the full viewport width with a bottom border `#E2E8F0`.
  - Primary Sidebar: `240px` fixed width with right border `#E2E8F0`. Collapses into an icon-only `72px` rail on detailed lecture and watch screens.
  - Main Content Canvas: Fluid region with `1.5rem` (`24px`) padding on `#F8FAFC`.
- **Workspace Column Configurations**:
  - *Browse & Dashboard Grid*: 4-column card grid (`gap: 1.5rem`), transitioning to 3 columns for comprehensive course progress cards.
  - *Watch Player Workspace*: 70% left column (video canvas, primary transcript, tutor metadata) and 30% right column (persistent AskTutor AI conversational dock and recommended lectures).
  - *Curriculum Builder*: 60% left column (tree structure) and 40% right column (lesson inspector).
  - *Split Authentication Shell*: 45% left brand gradient banner (`#1E3A8A` to `#0E5A6E`) and 55% right white form container hosting a centered `420px` card.

## Elevation & Depth

Visual hierarchy uses crisp boundary containment rather than aggressive drop shadows:
- **Base Canvas**: Neutral floor `#F8FAFC`. All primary content modules sit on elevated `#FFFFFF` surface layers.
- **Boundary System**: Structural framing is maintained by a universal `1px solid #E2E8F0` border on cards, sidebars, dropdowns, and form elements.
- **Ambient Shadows**:
  - *Resting Cards*: No heavy shadow; depth is achieved through the white card on slate-50 background framed by `#E2E8F0`.
  - *Hover State*: `box-shadow: 0 4px 12px -2px rgba(15, 23, 42, 0.08)`, gently elevating thumbnail cards on pointer focus.
  - *Flyout Menus & Drawers*: `box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.1), 0 8px 10px -6px rgba(15, 23, 42, 0.05)`.
  - *Modals*: Center-aligned with a `480px` standard width, resting on top of an opaque `rgba(15, 23, 42, 0.45)` backdrop blur.
- **In-Player Overlay Depth**: Media controls and time duration counters float above video layers using `background: rgba(15, 23, 42, 0.85)` with `backdrop-filter: blur(4px)`.

## Shapes

The design uses a hierarchical scale of corner radii:
- **Panels, Modals & Hero Cards (`16px`)**: Top-level containers, dashboard widgets, and large hero banners use `1rem` (`16px`).
- **Video Media & Thumbnails (`12px`)**: All `16:9` media viewports and thumbnail placeholders use `0.75rem` (`12px`).
- **Interactive Controls (`10px`)**: Action buttons, input fields, textareas, and dropdown menus utilize a balanced `10px` radius.
- **Pills & Status Badges (`9999px`)**: Category filter chips, duration badges, user progress tracks, and active sidebar item selections are fully rounded.
- **Avatars**: Circular (`50%`), accented with 2px white borders when grouped or positioned over hero covers.

## Components

### Buttons & Interactive Triggers
- **Primary CTA**: Solid `#2563EB` fill, `#FFFFFF` text, `10px` radius, font weight `600`, with `0.5rem 1rem` padding. On hover, background shifts to `#1D4ED8`.
- **Secondary / Outline**: `#FFFFFF` fill with `1px solid #E2E8F0`, `#0F172A` text. Hover shifts to `#F8FAFC`.
- **Hero White Button**: Pure `#FFFFFF` fill with `#1E3A8A` bold text for prominent CTAs on navy gradient surfaces.
- **AI Action Button**: Vibrant gradient fill (`linear-gradient(135deg, #0EA5E9, #2563EB)`), `#FFFFFF` text, paired with a cyan sparkle or paper-plane glyph.

### Category Chips & Navigation Items
- **Filter Chips**: Pill-shaped (`9999px`), `12px` or `14px` text. Inactive chips use `#F1F5F9` background with `#475569` text. Active chips take `#0F172A` fill with `#FFFFFF` text.
- **Sidebar Nav Links**: Left-aligned, `14px` weight `500`, `8px` padding. Active state features a soft blue background (`#E8F0FE`), primary blue icon and text (`#2563EB`), and full pill shape (`9999px`).

### Video & Course Cards
- **Media Card**: `#FFFFFF` background, `16px` radius, `1px solid #E2E8F0` border, `12px` inner padding.
- **Thumbnail**: Strict `16:9` aspect ratio, `12px` border radius, with bottom-right floating badge for time duration (`#0F172A` at 85% opacity, `11px` white text).
- **Progress Trackers**: Linear height `4px` with a neutral track `#E2E8F0` and fill `#2563EB` located directly beneath the thumbnail or course title.

### Form Inputs & Search Bar
- **Global Search Bar**: Embedded in the 64px header. Width scales to `480px` max, centered. `9999px` pill border, `#F8FAFC` background, `1px solid #E2E8F0`. Focus state: `#FFFFFF` fill, `#2563EB` border ring.
- **Standard Inputs**: `10px` radius, `40px` height, `14px` font size, placeholder `#94A3B8`.

### Subtitle Interaction & AskTutor Panel
- **Interactive Transcript**: Selectable transcript rows. Selected words get a `#2563EB` highlight with a contextual floating tooltip `"Ask AskTutor AI"`.
- **Copilot Message Stream**: AI messages render inside light blue tint cards (`#E8F0FE` or white with `1px solid #E2E8F0`), with inline timestamp tags linking directly to the video timeline.