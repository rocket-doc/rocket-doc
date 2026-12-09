import { ChannelParameters } from "@/components/AsyncAPI/ChannelParameters";
import { DirectionBadges } from "@/components/AsyncAPI/Direction";
import { AsyncServers } from "@/components/AsyncAPI/Servers";
import { Error, SectionBoundary } from "@/components/Error/Error";
import { ExternalDocsLink } from "@/components/ExternalDocsLink";
import { MarkdownWithUrl } from "@/components/MarkdownWithUrl";
import { PageHeader } from "@/components/PageHeader";
import { AsyncMessageEntry, ChannelServers, MessageRoute } from "@/lib/asyncapi";
import { SpecContext } from "@/lib/context";
import { useChannelFromRouter } from "@/lib/hooks/router";
import { Table, Tabs, Typography } from "antd";
import { useContext, useMemo } from "react";
import { Link } from "react-router-dom";

export function Channel() {
  const { asyncSpec } = useContext(SpecContext);
  const entry = useChannelFromRouter();

  const servers = useMemo(
    () => (asyncSpec && entry ? ChannelServers(asyncSpec, entry.channel) : []),
    [asyncSpec, entry]
  );

  if (!asyncSpec) return <Error title="AsyncAPI spec not loaded yet" />;
  if (!entry) return <Error title="Channel not found in current spec" />;

  const { channel } = entry;
  const hasParameters = Object.keys(channel.parameters ?? {}).length > 0;
  return (
    <div className="m-2 max-w-5xl">
      <PageHeader
        badge={<span className="rd-channel-badge rd-method-badge !text-sm">Channel</span>}
        title={entry.title}
        monoTitle
        summary={channel.summary}
        meta={<>
          {entry.address && <Typography.Text code copyable className="font-mono">{entry.address}</Typography.Text>}
          <ExternalDocsLink docs={channel.externalDocs} spec={asyncSpec} className="text-xs" />
        </>}
      />

      <Tabs
        items={[
          {
            key: "description",
            label: "Description",
            children: <>
              {channel.description && <>
                <h2 className="text-2xl">Description</h2>
                <MarkdownWithUrl className="m-2 mr-0">{channel.description}</MarkdownWithUrl>
              </>}
              {hasParameters && <>
                <h2 className="text-2xl">Parameters</h2>
                <SectionBoundary resetKey={entry.id}><ChannelParameters spec={asyncSpec} channel={channel} /></SectionBoundary>
              </>}
              <h2 className="text-2xl">Messages</h2>
              <MessagesTable messages={entry.messages} />
            </>,
          },
          {
            key: "connection",
            label: "Connection",
            children: <>
              <h2 className="text-2xl">Servers</h2>
              <SectionBoundary resetKey={entry.id}><AsyncServers spec={asyncSpec} servers={servers} address={entry.address} /></SectionBoundary>
            </>,
          },
        ]}
      />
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
            className={"font-mono rd-link" + (message.deprecated ? " line-through opacity-60" : "")}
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
