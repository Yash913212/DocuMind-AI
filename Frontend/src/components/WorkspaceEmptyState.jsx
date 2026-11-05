import { FilePlus2, LockKeyhole, UploadCloud } from "lucide-react";

export function WorkspaceEmptyState({
  title,
  description,
  actionLabel,
  onAction,
  isPrivate = false,
  className = "",
}) {
  const Icon = isPrivate ? LockKeyhole : FilePlus2;
  const accentClass = isPrivate
    ? "border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-300"
    : "border-brass/30 bg-brass/[0.06] text-brass";

  return (
    <section className={`workspace-empty-state rounded-2xl border p-5 sm:p-6 ${accentClass} ${className}`}>
      <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-current/20 bg-ink/50">
          <Icon size={21} aria-hidden="true" />
        </div>
        <p className="font-data-mono text-[10px] font-semibold uppercase tracking-[0.14em] opacity-80">
          {isPrivate ? "Private workspace" : "Evidence-first workflow"}
        </p>
        <h3 className="mt-1 font-hero text-xl text-parchment">{title}</h3>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-fog">{description}</p>
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-ink/70 px-3.5 py-2 text-xs font-ui-label font-semibold text-parchment transition-colors hover:bg-ink hover:text-brass"
        >
          <UploadCloud size={15} aria-hidden="true" />
          {actionLabel}
        </button>
      </div>
    </section>
  );
}
