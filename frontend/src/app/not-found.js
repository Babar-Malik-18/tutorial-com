import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/display";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-viewport max-w-xl items-center px-4">
      <EmptyState
        className="w-full"
        icon={SearchX}
        title="Page not found"
        description="The page you are looking for doesn't exist or has moved."
        action={<Button href="/">Go to home</Button>}
      />
    </main>
  );
}
