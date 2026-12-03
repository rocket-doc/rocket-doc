import { DirectionBadges } from "@/components/AsyncAPI/Direction";
import { AsyncChannelEntry, AsyncMessageEntry, ChannelRoute, MessageRoute } from "@/lib/asyncapi";
import { Collapse, Tooltip } from "antd";
import { NavLink } from "react-router-dom";

function MessageRow({ message }: { message: AsyncMessageEntry }) {
  return (<Tooltip title={message.message.summary ?? message.message.title} placement="right" showArrow>
    <NavLink to={MessageRoute(message.channelId, message.key)} end className={
      ({ isActive }) => "w-full flex justify-start items-center gap-1 px-2 py-0.5 cursor-pointer rd-sidebar-item "
        + (isActive ? "rd-sidebar-item-active " : "")
        + (message.message.deprecated ? "opacity-60" : "")
    }>
      <DirectionBadges actions={message.actions} short />
      <span className="whitespace-nowrap overflow-hidden text-ellipsis text-sm ml-1 font-mono">{message.name}</span>
    </NavLink>
  </Tooltip>)
}

type ChannelsSectionProps = {
  channels: AsyncChannelEntry[];
  // Collapse key of a channel, keys are shared with the other navbar sections
  collapseKey: (channelId: string) => string;
  activeKeys: string[];
  setActiveKeys: (keys: string[]) => void;
};

// Channels are collapsible groups of messages, the channel name links to its page
// while the arrow toggles the group
export function ChannelsSection({ channels, collapseKey, activeKeys, setActiveKeys }: ChannelsSectionProps) {
  return (<Collapse
    ghost
    activeKey={activeKeys}
    onChange={(keys) => setActiveKeys(typeof keys === "string" ? [keys] : keys)}
    items={channels.map((channel) => ({
      key: collapseKey(channel.id),
      collapsible: "icon",
      label: <NavLink
        to={ChannelRoute(channel.id)}
        end
        className={({ isActive }) => "flex flex-col rounded-md px-1 rd-sidebar-item " + (isActive ? "rd-sidebar-item-active" : "")}
      >
        <span className="text-sm font-medium">{channel.title}</span>
        {channel.address && <small className="opacity-60 font-mono truncate">{channel.address}</small>}
      </NavLink>,
      children: channel.messages.map((message) => <MessageRow key={message.id} message={message} />),
      styles: {
        header: { color: "var(--rd-sidebar-fg)", padding: "0.1rem 0.5rem", alignItems: "center" },
        body: { padding: 0 },
      },
    }))}
  />)
}
