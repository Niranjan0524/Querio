import type { ReactNode } from "react";

interface LoadingStateProps {
  title: string;
  description?: string;
  variant?: "inline" | "panel" | "page";
  children?: ReactNode;
}

export function LoadingState({ title, description, variant = "inline", children }: LoadingStateProps) {
  return (
    <div aria-live="polite" aria-busy="true" className={`querio-loading querio-loading-${variant}`} role="status">
      <span aria-hidden="true" className="querio-loading-mark"><i /><i /></span>
      <span className="querio-loading-copy">
        <strong>{title}</strong>
        {description && <span>{description}</span>}
        {children}
      </span>
      {variant !== "inline" && <span aria-hidden="true" className="querio-loading-shimmer"><i /><i /><i /></span>}
    </div>
  );
}
