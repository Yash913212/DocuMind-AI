import { FilePlus2, LockKeyhole, UploadCloud, Sparkles } from "lucide-react";

export function WorkspaceEmptyState({
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  isPrivate = false,
  className = "",
}) {
  const Icon = isPrivate ? LockKeyhole : FilePlus2;

  return (
    <section
      className={`workspace-empty-state rounded-lg border border-[var(--theme-border-strong)] bg-[var(--theme-surface)] p-6 sm:p-7 ${className}`}
    >
      <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--theme-border)] bg-[var(--theme-bg)] text-[var(--brand-silver)]">
          <Icon size={21} aria-hidden="true" />
        </div>
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--theme-muted)]">
          {isPrivate ? "Local Private Collection" : "Evidence-Grounded Intelligence"}
        </p>
        <h3 className="mt-1 font-sans text-xl font-medium text-[var(--theme-text)]">
          {title}
        </h3>
        <p className="mt-2 max-w-xl text-xs leading-relaxed text-[var(--theme-muted)]">
          {description}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onAction}
            className="studio-button studio-button-primary text-xs"
          >
            <UploadCloud size={15} aria-hidden="true" />
            {actionLabel}
          </button>
          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="studio-button text-xs text-[var(--theme-text)] hover:text-[var(--brand-red)]"
            >
              <Sparkles size={14} aria-hidden="true" className="text-[var(--brand-red)]" />
              {secondaryActionLabel}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
