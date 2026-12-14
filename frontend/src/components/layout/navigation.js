import {
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  Compass,
  CreditCard,
  FileText,
  History,
  Home,
  LayoutDashboard,
  ListChecks,
  MessageSquareText,
  Settings,
  ShieldCheck,
  Upload,
  User,
  Users,
  Wallet,
  Banknote,
  Library,
  ListVideo, ThumbsUp,
  Clapperboard,
  GraduationCap,
  CircleDollarSign,
  UserCog,
  Flag,
  Scale,
  Trophy,
  UserCheck,
  Rss,
} from "lucide-react";

/**
 * Sidebar navigation for each role. Items marked `soon` are approved SRS
 * features whose screens are not built yet. They are shown disabled, so the
 * navigation matches the SRS without linking to placeholder pages.
 * Off-scope mockup items (Smart Summaries, Subscriptions) are left out.
 */
export const navigation = {
  student: [
    {
      items: [
        { label: "Home", href: "/", icon: Home },
        { label: "Explore", href: "/explore", icon: Compass },
        { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, private: true },
      ],
    },
    {
      title: "You",
      private: true, // hidden from visitors who are not signed in
      items: [
        { label: "Your Courses", href: "/my-courses", icon: BookOpen },
        { label: "Your Profile", href: "/profile", icon: User },
        { label: "Watch History", href: "/history", icon: History },
        { label: "Following", href: "/following", icon: Rss },
        { label: "Playlists", href: "/playlists", icon: ListVideo },
        { label: "Liked Videos", href: "/liked", icon: ThumbsUp },
      ],
    },
    {
      title: "AI Features",
      private: true,
      items: [{ label: "AskTutor AI Chat", href: "/asktutor", icon: MessageSquareText }],
    },
    {
      title: "Teach",
      private: true,
      // Open to everyone signed in: a Tutor goes to the studio, a Student sees how to apply (RequireRole).
      items: [{ label: "Tutor Studio", href: "/studio", icon: Clapperboard }],
    },
  ],
  tutor: [
    {
      items: [
        { label: "Tutor Dashboard", href: "/studio", icon: LayoutDashboard },
        { label: "Content", href: "/studio/content", icon: Library },
        { label: "Followers", href: "/studio/followers", icon: UserCheck },
        { label: "Create content", href: "/studio/new", icon: Upload },
      ],
    },
    {
      title: "Monetization",
      items: [
        { label: "Monetization", href: "/studio/monetization", icon: CircleDollarSign },
        { label: "Earnings", href: "/studio/earnings", icon: Wallet },
        { label: "Withdrawals", href: "/studio/withdrawals", icon: Banknote },
      ],
    },
    {
      title: "Learning",
      // Back to the student side of the platform: a Tutor is also a Student (D4).
      items: [{ label: "Learning mode", href: "/", icon: GraduationCap }],
    },
  ],
  checker: [
    {
      items: [
        { label: "Dashboard", href: "/checker", icon: LayoutDashboard },
        { label: "Review Queue", href: "/checker/queue", icon: ClipboardList },
        { label: "Review Criteria", href: "/checker/criteria", icon: ListChecks },
        { label: "Reviewed History", href: "/checker/history", icon: ClipboardCheck },
        { label: "Reports to review", href: "/checker/reports", icon: Flag },
      ],
    },
  ],
  admin: [
    {
      items: [
        { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
        { label: "Content Approvals", href: "/admin/approvals", icon: ShieldCheck },
        { label: "All Content", href: "/admin/content", icon: FileText },
        { label: "Tutor Applications", href: "/admin/applications", icon: GraduationCap },
        { label: "Users", href: "/admin/users", icon: Users },
        { label: "Content Checkers", href: "/admin/checkers", icon: UserCheck },
        // The Admin manages the Content Checker accounts: add, password, email, remove (owner's decision, 2026-12-13).
        { label: "Staff", href: "/admin/staff", icon: UserCog },
      ],
    },
    {
      title: "Moderation",
      items: [
        { label: "Reports", href: "/admin/reports", icon: Flag },
        { label: "Appeals", href: "/admin/appeals", icon: Scale },
        { label: "Rankings", href: "/admin/rankings", icon: Trophy },
      ],
    },
    {
      title: "Finance",
      items: [
        { label: "Payments", href: "/admin/payments", icon: CreditCard },
        { label: "Withdrawals", href: "/admin/withdrawals", icon: Banknote },
      ],
    },
    {
      title: "System",
      items: [{ label: "System Settings", href: "/admin/settings", icon: Settings }],
    },
  ],
};

export const areaLabels = {
  student: null,
  tutor: "Tutor Studio",
  checker: "Content Checker",
  admin: "Admin",
};
