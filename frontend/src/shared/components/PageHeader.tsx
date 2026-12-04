import { forwardRef, type ReactNode } from "react";

type PageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  /** Right-aligned actions (buttons, links). */
  actions?: ReactNode;
};

/**
 * The one page header of the app shell: title and description sit on the
 * page background, outside any panel, so their left edge lines up with the
 * edges of the panels below on every page.
 */
export const PageHeader = forwardRef<HTMLDivElement, PageHeaderProps>(function PageHeader(
  { title, description, actions },
  ref,
) {
  return (
    <div ref={ref} className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 pt-1">
      <div className="min-w-0">
        <h1 data-enter="lead" className="font-serif text-[28px] font-medium leading-tight tracking-[-0.01em] text-c-text">
          {title}
        </h1>
        {description && (
          <p data-enter="support" className="mt-1 max-w-[70ch] text-[12px] leading-relaxed text-c-muted">{description}</p>
        )}
      </div>
      {actions && <div data-enter="support" className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
});
