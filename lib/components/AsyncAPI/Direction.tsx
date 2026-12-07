import { Directions } from "@/lib/asyncapi";
import { AsyncAPIAction } from "@/lib/asyncapi_types";
import { IconDownload, IconPointFilled, IconUpload } from "@tabler/icons-react";
import { Tooltip } from "antd";

// Directions are shown from the client point of view, the usual reader of the documentation:
// upload for the messages clients send (`receive` operations of the API),
// download for the messages clients receive (`send` operations of the API).
const directionIcons = {
  receive: IconUpload,
  send: IconDownload,
} satisfies Record<AsyncAPIAction, unknown>;

export function DirectionIcon({ action, size = 14 }: { action: AsyncAPIAction; size?: number }) {
  const Icon = directionIcons[action];
  return <Icon size={size} stroke={2.25} className={`rd-direction-${action} flex-none`} aria-label={Directions[action].label} />;
}

type DirectionBadgeProps = {
  action: AsyncAPIAction;
  // Only shows the icon, without border nor background, like the HTTP methods of the navbar
  short?: boolean;
  className?: string;
};

// Displays the direction of a message, colors are defined in index.css (`--color-direction-*`)
export function DirectionBadge({ action, short, className }: DirectionBadgeProps) {
  const direction = Directions[action];
  return (
    <Tooltip title={direction.description}>
      <span className={`rd-direction-${action} rd-method-badge gap-1${short ? " rd-badge-plain" : ""}${className ? ` ${className}` : ""}`}>
        <DirectionIcon action={action} size={short ? 16 : 14} />
        {!short && direction.label}
      </span>
    </Tooltip>
  );
}

type DirectionBadgesProps = {
  actions: AsyncAPIAction[];
  short?: boolean;
  className?: string;
};

export function DirectionBadges({ actions, short, className }: DirectionBadgesProps) {
  if (actions.length === 0) {
    return (
      <Tooltip title="No operation references this message, its direction is unknown">
        <span className={`rd-method-badge gap-1 opacity-60${short ? " rd-badge-plain" : ""}${className ? ` ${className}` : ""}`}>
          <IconPointFilled size={short ? 16 : 14} className="flex-none" />{!short && "Unknown"}
        </span>
      </Tooltip>
    );
  }
  return <>{actions.map((action) => <DirectionBadge key={action} action={action} short={short} className={className} />)}</>;
}

// Explains the direction icons of the navbar
export function DirectionLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 pb-1 text-xs" style={{ color: "var(--rd-sidebar-fg-muted)" }}>
      {(["receive", "send"] as const).map((action) => (
        <span key={action} className="inline-flex items-center gap-1">
          <DirectionIcon action={action} size={16} />
          {Directions[action].legend}
        </span>
      ))}
    </div>
  );
}
