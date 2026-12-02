import { LoadingState } from "@/components/loading-state";

export default function Loading() {
  return (
    <main className="route-loading-screen" aria-label="Page loading">
      <div className="route-loading-brand"><span className="brand-mark" aria-hidden="true">q</span><span>querio</span></div>
      <LoadingState
        description="Getting your questions, workspace, and progress ready."
        title="Preparing your workspace"
        variant="page"
      />
    </main>
  );
}
