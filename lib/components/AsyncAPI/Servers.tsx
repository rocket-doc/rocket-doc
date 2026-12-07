import { BrokenRefText } from "@/components/BrokenRefText";
import { ServerList } from "@/components/Servers/ServerList";
import { AsyncSecuritySchemeDescription, AsyncServerEntry, ResolveSecurity, ServerUrl } from "@/lib/asyncapi";
import { AsyncAPIObject } from "@/lib/asyncapi_types";
import { Tag, Tooltip } from "antd";

type AsyncServersProps = {
  spec: AsyncAPIObject;
  servers: AsyncServerEntry[];
  // Channel address appended to the server URLs
  address?: string | null;
};

// Lists the servers a client connects to, with the security schemes they require
export function AsyncServers({ spec, servers, address }: AsyncServersProps) {
  return <ServerList servers={servers.map((entry) => {
    if (entry.error) {
      return { key: entry.name, name: entry.name, url: "", details: <BrokenRefText error={entry.error} /> };
    }
    const { server } = entry;
    return {
      key: entry.name,
      name: entry.name,
      url: ServerUrl(server, address),
      subtitle: [server.protocolVersion && `${server.protocol} ${server.protocolVersion}`, server.title ?? server.summary]
        .filter(Boolean).join(" · ") || undefined,
      description: server.description,
      details: <ServerSecurity spec={spec} security={server.security} />,
    };
  })} />;
}

function ServerSecurity({ spec, security }: { spec: AsyncAPIObject; security: Parameters<typeof ResolveSecurity>[1] }) {
  const requirements = ResolveSecurity(spec, security);
  if (requirements.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1 text-sm">
      <span className="opacity-70">Security:</span>
      {requirements.map((requirement) => requirement.error
        ? <BrokenRefText key={requirement.name} error={requirement.error} />
        : <Tooltip key={requirement.name} title={requirement.scheme.description}>
          <Tag color="gold" className="m-0">{requirement.name}: {AsyncSecuritySchemeDescription(requirement.scheme)}</Tag>
        </Tooltip>)}
    </div>
  );
}
