import { RankingsBoard } from "./RankingsBoard";

export const metadata = { title: "Rankings" };

/** Course and Tutor rankings by rating (owner's request, 2026-12-13). */
export default function AdminRankingsPage() {
  return <RankingsBoard />;
}
