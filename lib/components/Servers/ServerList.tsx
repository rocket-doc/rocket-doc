import { MarkdownWithUrl } from "@/components/MarkdownWithUrl";
import { Tag, Typography } from "antd";
import { ReactNode } from "react";

export type ServerListItem = {
  key: string;
  // Server name, AsyncAPI servers are named
  name?: string;
  url: string;
  // Protocol version, short title...
  subtitle?: string;
  description?: string;
  // Extra details, eg. the security schemes of AsyncAPI servers
  details?: ReactNode;
};

// Lists servers with their copyable URL, for OpenAPI and AsyncAPI documents
export function ServerList({ servers, empty = "No server declared." }: { servers: ServerListItem[]; empty?: string }) {
  if (servers.length === 0) return <p className="opacity-70">{empty}</p>;

  return (
    <ul className="flex flex-col gap-2 pl-0 list-none">
      {servers.map(({ key, name, url, subtitle, description, details }) => (
        <li key={key} className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            {name && <Tag className="m-0">{name}</Tag>}
            {url && <Typography.Text code copyable className="break-all">{url}</Typography.Text>}
            {subtitle && <small className="opacity-70">{subtitle}</small>}
          </div>
          {description && <MarkdownWithUrl className="text-sm opacity-80">{description}</MarkdownWithUrl>}
          {details}
        </li>
      ))}
    </ul>
  );
}
