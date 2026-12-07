import { ReactNode } from "react";

type PageHeaderProps = {
  // Kind of the page: method badge, direction badges, channel tag...
  badge: ReactNode;
  title: ReactNode;
  // Monospaced title, for paths & message names
  monoTitle?: boolean;
  // Tags shown next to the title: webhook, deprecated...
  flags?: ReactNode;
  summary?: string;
  // Metadata row: identifiers, tags, content type, external docs...
  meta?: ReactNode;
};

// Header shared by the operation, webhook, channel and message pages
export function PageHeader({ badge, title, monoTitle, flags, summary, meta }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        {badge}
        <h1 className={"text-2xl font-semibold break-all m-0" + (monoTitle ? " font-mono" : "")}>{title}</h1>
        {flags}
      </div>
      {summary && <h2 className="text-lg font-normal opacity-80 m-0">{summary}</h2>}
      {meta && <div className="flex flex-wrap items-center gap-2 text-sm">{meta}</div>}
    </div>
  );
}
