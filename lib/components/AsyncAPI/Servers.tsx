import { MarkdownWithUrl } from "@/components/MarkdownWithUrl";
import { AsyncSecuritySchemeDescription, AsyncServerEntry, ResolveSecurity, ServerUrl } from "@/lib/asyncapi";
import { AsyncAPIObject } from "@/lib/asyncapi_types";
import { Tag, Tooltip, Typography } from "antd";

type ServersListProps = {
  spec: AsyncAPIObject;
  servers: AsyncServerEntry[];
  // Channel address appended to the server URLs
  address?: string | null;
};

// Lists the servers a client connects to, with the security schemes they require
export function ServersList({ spec, servers, address }: ServersListProps) {
  if (servers.length === 0) return <p className="opacity-70">No server declared.</p>;

  return (
    <ul className="flex flex-col gap-2 pl-0 list-none">
      {servers.map(({ name, server }) => {
        const security = ResolveSecurity(spec, server.security);
        return (
          <li key={name} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Tag className="m-0">{name}</Tag>
              <Typography.Text code copyable className="break-all">{ServerUrl(server, address)}</Typography.Text>
              {server.protocolVersion && <small className="opacity-70">{server.protocol} {server.protocolVersion}</small>}
            </div>
            {(server.title || server.summary) && <small className="opacity-80">{server.title ?? server.summary}</small>}
            {server.description && <MarkdownWithUrl className="text-sm opacity-80">{server.description}</MarkdownWithUrl>}
            {security.length > 0 && <div className="flex flex-wrap items-center gap-1 text-sm">
              <span className="opacity-70">Security:</span>
              {security.map(({ name, scheme }) => (
                <Tooltip key={name} title={scheme.description}>
                  <Tag color="gold" className="m-0">{name}: {AsyncSecuritySchemeDescription(scheme)}</Tag>
                </Tooltip>
              ))}
            </div>}
          </li>
        );
      })}
    </ul>
  );
}
