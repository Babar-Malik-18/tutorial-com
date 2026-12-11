import { VideoPlayer } from "./VideoPlayer";

// Published videos come from the review workflow at run time, so the build needs only a sample id (Cache Components).
export function generateStaticParams() {
  return [{ videoId: "sample" }];
}

export const metadata = { title: "Video" };

/** Watch a published standalone video (C01): SRS M3-FE-1, M4-FE-1. */
export default async function VideoPage({ params }) {
  const { videoId } = await params;
  return <VideoPlayer videoId={videoId} />;
}
