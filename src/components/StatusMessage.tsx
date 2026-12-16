import type { ReactNode } from "react";

interface StatusMessageProps {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
}

/** Empty and error states: what happened + what to do next. */
export function StatusMessage({ title, description, icon, actions }: StatusMessageProps) {
  return (
    <div className="mx-4 mt-4 flex flex-col items-center rounded-3xl bg-surface-2 px-6 py-9 text-center" role="status">
      {icon && <div className="mb-3 grid size-14 place-items-center rounded-2xl bg-surface text-accent">{icon}</div>}
      <p className="text-title font-semibold">{title}</p>
      {description && <p className="mt-1.5 max-w-[34ch] text-ui leading-relaxed text-ink-2">{description}</p>}
      {actions && <div className="mt-5 flex w-full max-w-xs flex-col gap-2">{actions}</div>}
    </div>
  );
}

export function RowSkeleton() {
  return (
    <li className="flex min-h-[4.75rem] items-center gap-3 py-3 pr-4 pl-3" aria-hidden="true">
      <span className="skeleton size-9 rounded-xl" />
      <span className="min-w-0 flex flex-1 flex-col gap-2">
        <span className="skeleton h-4 w-full" />
        <span className="skeleton h-3 w-20" />
      </span>
      <span className="skeleton h-7 w-20" />
    </li>
  );
}
