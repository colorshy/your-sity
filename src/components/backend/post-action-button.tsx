"use client";
import { useId } from "react";
import { useFormStatus } from "react-dom";
export function PostActionButton({
  label,
  count,
  active,
  children,
}: {
  label: string;
  count?: number;
  active: boolean;
  children: React.ReactNode;
}) {
  const countId = useId();
  const { pending } = useFormStatus();
  return (
    <button
      aria-label={label}
      aria-describedby={count === undefined ? undefined : countId}
      aria-pressed={active}
      aria-busy={pending}
      disabled={pending}
    >
      {children}
      {count !== undefined && <span id={countId}>{count}</span>}
    </button>
  );
}
