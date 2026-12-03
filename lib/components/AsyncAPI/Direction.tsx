import { Directions } from "@/lib/asyncapi";
import { AsyncAPIAction } from "@/lib/asyncapi_types";
import { Tooltip } from "antd";

type DirectionBadgeProps = {
  action: AsyncAPIAction;
  // Only shows the arrow, useful in narrow containers like the navbar
  short?: boolean;
  className?: string;
};

// Displays the direction of a message: ↑ sent by clients (`receive` operation), ↓ sent by the API (`send` operation).
// Colors are defined in index.css
export function DirectionBadge({ action, short, className }: DirectionBadgeProps) {
  const direction = Directions[action];
  return (
    <Tooltip title={direction.description}>
      <span className={`rd-direction-${action} rd-method-badge${short ? " rd-direction-short" : ""}${className ? ` ${className}` : ""}`}>
        {short ? direction.arrow : `${direction.arrow} ${direction.label}`}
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
        <span className={`rd-method-badge opacity-60${short ? " rd-direction-short" : ""}${className ? ` ${className}` : ""}`}>{short ? "•" : "• Unknown"}</span>
      </Tooltip>
    );
  }
  return <>{actions.map((action) => <DirectionBadge key={action} action={action} short={short} className={className} />)}</>;
}
