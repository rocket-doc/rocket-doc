import { DirectionBadges, DirectionIcon } from "@/components/AsyncAPI/Direction";
import { ChannelParameters } from "@/components/AsyncAPI/ChannelParameters";
import { AsyncServers } from "@/components/AsyncAPI/Servers";
import { BrokenRefText } from "@/components/BrokenRefText";
import { CodeViewer } from "@/components/Code/Viewer";
import DeprecatedTooltip from "@/components/DeprecatedTooltip";
import { Error, SectionBoundary } from "@/components/Error/Error";
import { ExternalDocsLink } from "@/components/ExternalDocsLink";
import { MarkdownWithUrl } from "@/components/MarkdownWithUrl";
import { PageHeader } from "@/components/PageHeader";
import { Schema } from "@/components/Schema/Schema";
import {
  AsyncMessageEntry,
  ChannelRoute,
  ChannelServers,
  Directions,
  FindChannel,
  MessageRoute,
  MessageSchema,
  ReplyMessages,
} from "@/lib/asyncapi";
import { AsyncAPICorrelationIdObject, AsyncAPIObject, AsyncAPITagObject } from "@/lib/asyncapi_types";
import { SpecContext } from "@/lib/context";
import { GenerateExampleStringForSchema } from "@/lib/example";
import { useMessageFromRouter } from "@/lib/hooks/router";
import { Language } from "@/lib/language";
import { MediaTypeToLanguage } from "@/lib/media_type";
import { ResolveRef } from "@/lib/ref";
import { Alert, Tag, Typography } from "antd";
import { stringify as stringifyYAML } from 'yaml';
import { useContext, useMemo } from "react";
import { Link } from "react-router-dom";

// Message page: everything a client needs to exchange the message, the servers & security of its channel
// and an example payload (which a future websocket "Try it" could reuse)
export function Message() {
  const { asyncSpec } = useContext(SpecContext);
  const entry = useMessageFromRouter();

  if (!asyncSpec) return <Error title="AsyncAPI spec not loaded yet" />;
  if (!entry) return <Error title="Message not found in current spec" />;
  return <MessageDetails entry={entry} spec={asyncSpec} />
}

type MessageDetailsProps = {
  entry: AsyncMessageEntry;
  spec: AsyncAPIObject;
};

function MessageDetails({ entry, spec }: MessageDetailsProps) {
  const { message } = entry;
  const channel = useMemo(() => FindChannel(spec, entry.channelId), [spec, entry]);
  const servers = useMemo(() => ChannelServers(spec, channel?.channel), [spec, channel]);
  const contentType = message.contentType ?? spec.defaultContentType;
  const payload = useMemo(() => MessageSchema(message.payload, spec), [message, spec]);
  const headers = useMemo(() => MessageSchema(message.headers, spec), [message, spec]);
  const correlationId = useMemo(
    () => message.correlationId && ResolveRef<AsyncAPICorrelationIdObject>(message.correlationId, spec),
    [message, spec]
  );
  const replies = useMemo(
    () => entry.operations.flatMap(({ id, operation }) => {
      const messages = ReplyMessages(spec, operation);
      return messages.length ? [{ id, messages }] : [];
    }),
    [entry, spec]
  );
  const tags = (message.tags ?? []).map((tag) => ResolveRef<AsyncAPITagObject>(tag, spec));
  const hasParameters = Object.keys(channel?.channel.parameters ?? {}).length > 0;

  return (
    <div className="m-2 max-w-5xl flex flex-col gap-3">
      <PageHeader
        badge={<DirectionBadges actions={entry.actions} className="!text-sm" />}
        title={entry.name}
        monoTitle
        flags={<>
          {message.title && message.title !== entry.name && <span className="text-lg opacity-80">{message.title}</span>}
          {message.deprecated && <Tag color="red" className="flex items-center gap-1">Deprecated<DeprecatedTooltip /></Tag>}
        </>}
        summary={message.summary}
        meta={<>
          <span>
            Channel <Link to={ChannelRoute(entry.channelId)} className="rd-link">{channel?.title ?? entry.channelId}</Link>
            {channel?.address && <Typography.Text code className="ml-1">{channel.address}</Typography.Text>}
          </span>
          <Typography.Text code copyable={{ text: entry.key }} className="text-xs">{entry.key}</Typography.Text>
          {contentType && <Tag className="m-0">{contentType}</Tag>}
          {tags.map(({ value, error }, i) => error
            ? <BrokenRefText key={i} error={error} />
            : <Tag key={value.name} className="m-0">{value.name}</Tag>)}
          <ExternalDocsLink docs={message.externalDocs} spec={spec} className="text-xs" />
        </>}
      />

      {entry.actions.length > 0 && <Alert
        type="info"
        showIcon
        icon={<DirectionIcon action={entry.actions[0]} size={20} />}
        message={entry.actions.map((action) => `${Directions[action].description}.`).join(" ")}
        description={entry.operations.length > 0 && <span className="text-xs">
          Operations: {entry.operations.map(({ id }) => <Typography.Text key={id} code className="text-xs">{id}</Typography.Text>)}
        </span>}
      />}

      {message.description && <MarkdownWithUrl>{message.description}</MarkdownWithUrl>}

      {hasParameters && channel && <div>
        <h2 className="text-xl">Channel parameters</h2>
        <SectionBoundary><ChannelParameters spec={spec} channel={channel.channel} /></SectionBoundary>
      </div>}

      {correlationId && <div>
        <h2 className="text-xl">Correlation ID</h2>
        {correlationId.error
          ? <BrokenRefText error={correlationId.error} />
          : <>
            <Typography.Text code copyable>{correlationId.value.location}</Typography.Text>
            {correlationId.value.description && <MarkdownWithUrl className="text-sm opacity-80">{correlationId.value.description}</MarkdownWithUrl>}
          </>}
      </div>}

      {replies.length > 0 && <div>
        <h2 className="text-xl">Replies</h2>
        <ul className="list-disc pl-5">
          {replies.map(({ id, messages }) => <li key={id}>
            <Typography.Text code className="text-xs">{id}</Typography.Text> expects{" "}
            {messages.map((reply, i) => <span key={reply.id} className="inline-flex items-center gap-1">
              {i > 0 && ", "}
              <DirectionBadges actions={reply.actions} short />
              <Link to={MessageRoute(reply.channelId, reply.key)} className="font-mono rd-link">{reply.name}</Link>
            </span>)}
          </li>)}
        </ul>
      </div>}

      {(headers.schema || headers.unsupportedFormat) && <div>
        <h2 className="text-xl">Headers</h2>
        <SectionBoundary><MessageSchemaView spec={spec} value={headers} /></SectionBoundary>
      </div>}

      <div>
        <h2 className="text-xl">Payload</h2>
        <SectionBoundary><MessageSchemaView spec={spec} value={payload} /></SectionBoundary>
      </div>

      {payload.schema && <div>
        <h2 className="text-xl">Example</h2>
        <SectionBoundary><MessageExample entry={entry} spec={spec} contentType={contentType} /></SectionBoundary>
      </div>}

      <div>
        <h2 className="text-xl">Connection</h2>
        <SectionBoundary><AsyncServers spec={spec} servers={servers} address={channel?.address} /></SectionBoundary>
      </div>
    </div>
  )
}

function MessageSchemaView({ spec, value }: { spec: AsyncAPIObject; value: MessageSchema }) {
  if (value.unsupportedFormat) {
    return <Alert type="warning" showIcon message={`Schema format ${value.unsupportedFormat} is not supported yet`} />;
  }
  if (!value.schema) return <p className="opacity-70">No payload.</p>;
  return <Schema schema={value.schema} spec={spec} />;
}

type MessageExampleProps = {
  entry: AsyncMessageEntry;
  spec: AsyncAPIObject;
  contentType?: string;
};

// The first example declared by the message is used, an example is generated from the payload schema otherwise
function MessageExample({ entry, spec, contentType }: MessageExampleProps) {
  const language = MediaTypeToLanguage(contentType) === Language.YAML ? Language.YAML : Language.JSON;
  const example = useMemo(() => {
    const declared = entry.message.examples?.find((example) => example.payload !== undefined);
    if (declared) {
      return language === Language.YAML
        ? stringifyYAML(declared.payload, { indent: 2 })
        : JSON.stringify(declared.payload, null, 2);
    }
    // Broken references give `null` values, as for OpenAPI examples
    return GenerateExampleStringForSchema(MessageSchema(entry.message.payload, spec).schema, spec, language);
  }, [entry, spec, language]);

  if (!example) return null;
  return <div className="max-h-[50vh] overflow-y-auto rd-scroll"><CodeViewer code={example} language={language} /></div>;
}
