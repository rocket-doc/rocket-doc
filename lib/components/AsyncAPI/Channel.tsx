import { DirectionBadges } from "@/components/AsyncAPI/Direction";
import { ServersList } from "@/components/AsyncAPI/Servers";
import { Error } from "@/components/Error/Error";
import { MarkdownWithUrl } from "@/components/MarkdownWithUrl";
import { AsyncMessageEntry, ChannelServers, MessageRoute } from "@/lib/asyncapi";
import { AsyncAPIParameterObject } from "@/lib/asyncapi_types";
import { SpecContext } from "@/lib/context";
import { useChannelFromRouter } from "@/lib/hooks/router";
import { GetRef } from "@/lib/ref";
import { IconExternalLink } from "@tabler/icons-react";
import { Table, Tag, Typography } from "antd";
import { useContext, useMemo } from "react";
import { Link } from "react-router-dom";

export function Channel() {
  const { asyncSpec } = useContext(SpecContext);
  const entry = useChannelFromRouter();

  const servers = useMemo(
    () => (asyncSpec && entry ? ChannelServers(asyncSpec, entry.channel) : []),
    [asyncSpec, entry]
  );
  const parameters = useMemo(() => Object.entries(entry?.channel.parameters ?? {}).flatMap(([name, parameter]) => {
    try {
      return [{ key: name, name, parameter: GetRef<AsyncAPIParameterObject>(parameter, asyncSpec!)[0] }];
    } catch {
      return [];
    }
  }), [entry, asyncSpec]);

  if (!asyncSpec) return <Error title="AsyncAPI spec not loaded yet" />;
  if (!entry) return <Error title="Channel not found in current spec" />;

  const { channel } = entry;
  const externalDocs = channel.externalDocs && GetRef(channel.externalDocs, asyncSpec)[0];
  return (
    <div className="m-2 max-w-5xl flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Tag color="cyan" className="m-0">Channel</Tag>
          <h1 className="text-2xl font-semibold m-0">{entry.title}</h1>
        </div>
        {entry.address && <Typography.Text code copyable className="font-mono w-fit">{entry.address}</Typography.Text>}
        {channel.summary && <h2 className="text-lg font-normal opacity-80 m-0">{channel.summary}</h2>}
        {externalDocs?.url && (
          <a href={externalDocs.url} target="_blank" rel="noreferrer" className="text-xs inline-flex items-center gap-1">
            {externalDocs.description ?? "External documentation"}<IconExternalLink size={14} />
          </a>
        )}
      </div>

      {channel.description && <MarkdownWithUrl>{channel.description}</MarkdownWithUrl>}

      <div>
        <h2 className="text-xl">Servers</h2>
        <ServersList spec={asyncSpec} servers={servers} address={entry.address} />
      </div>

      {parameters.length > 0 && <div>
        <h2 className="text-xl">Parameters</h2>
        <Table
          size="small"
          pagination={false}
          rootClassName="overflow-x-auto"
          dataSource={parameters}
          columns={[
            { key: "name", title: "Name", render: (_, { name }) => <Typography.Text code>{name}</Typography.Text> },
            {
              key: "values", title: "Values", render: (_, { parameter }) => (<>
                {parameter.enum && <div>{parameter.enum.map((value) => <Tag key={value}>{value}</Tag>)}</div>}
                {parameter.default && <small className="opacity-70">Default: {parameter.default}</small>}
              </>)
            },
            { key: "description", title: "Description", render: (_, { parameter }) => parameter.description && <MarkdownWithUrl>{parameter.description}</MarkdownWithUrl> },
          ]}
        />
      </div>}

      <div>
        <h2 className="text-xl">Messages</h2>
        <MessagesTable messages={entry.messages} />
      </div>
    </div>
  )
}

function MessagesTable({ messages }: { messages: AsyncMessageEntry[] }) {
  return (<Table<AsyncMessageEntry>
    size="small"
    pagination={false}
    rootClassName="overflow-x-auto"
    rowKey="id"
    dataSource={messages}
    columns={[
      {
        key: "direction",
        title: "Direction",
        render: (_, { actions }) => <div className="flex gap-1"><DirectionBadges actions={actions} /></div>,
      },
      {
        key: "message",
        title: "Message",
        render: (_, { channelId, key, name, message }) => (
          <Link
            to={MessageRoute(channelId, key)}
            className={"font-mono text-blue-600 dark:text-blue-400 hover:underline" + (message.deprecated ? " line-through opacity-60" : "")}
          >{name}</Link>
        ),
      },
      {
        key: "summary",
        title: "Summary",
        render: (_, { message }) => message.summary && <MarkdownWithUrl className="text-sm">{message.summary}</MarkdownWithUrl>,
      },
    ]}
  />)
}
