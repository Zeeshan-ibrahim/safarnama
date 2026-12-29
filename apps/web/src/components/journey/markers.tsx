import {
  BedDouble,
  Binoculars,
  Building2,
  Castle,
  CircleDot,
  Coffee,
  Fuel,
  Landmark,
  type LucideIcon,
  MapPin,
  PlugZap,
  TriangleAlert,
  Utensils,
  Waves,
} from "lucide-react";
import {
  type Item,
  type ItemKind,
  KIND_LABELS,
  nightsLabel,
  type StopLook,
  type StopView,
} from "@/lib/journey-view";

const ICONS: Record<ItemKind, LucideIcon> = {
  fuel: Fuel,
  charging: PlugZap,
  food: Utensils,
  rest_area: Coffee,
  viewpoint: Binoculars,
  attraction: Landmark,
  stay: BedDouble,
  town: Building2,
  destination: MapPin,
  pass: TriangleAlert,
};

const TONES = {
  pine: { edge: "fill-page stroke-pine", icon: "text-pine" },
  lake: { edge: "fill-page stroke-lake", icon: "text-lake" },
  alert: { edge: "fill-page stroke-alert", icon: "text-alert" },
  seen: { edge: "fill-pine-tint stroke-pine", icon: "text-pine" },
  here: { edge: "fill-pine stroke-pine", icon: "text-page" },
  selected: { edge: "fill-selected stroke-selected", icon: "text-on-selected" },
};

/** Kinds differ by icon first and by colour second. */
function look(item: Pick<Item, "kind" | "type">): {
  Icon: LucideIcon;
  tone: keyof typeof TONES;
} {
  const type = item.type?.toLowerCase() ?? "";
  if (item.kind === "pass") return { Icon: TriangleAlert, tone: "alert" };
  if (type.includes("lake")) return { Icon: Waves, tone: "lake" };
  if (/fort|palace|castle/.test(type)) return { Icon: Castle, tone: "pine" };
  return {
    Icon: ICONS[item.kind],
    tone: item.kind === "viewpoint" ? "lake" : "pine",
  };
}

interface State {
  selected: boolean;
  hovered: boolean;
  seen: boolean;
}

// A roadside kilometre stone: rounded top, flat base. Nothing else uses this shape.
const STONE = "M2 38V16a14 14 0 0 1 28 0v22z";

const grow = ({ selected, hovered }: State) =>
  `origin-bottom overflow-visible transition-transform motion-reduce:transition-none ${selected ? "scale-[1.18]" : hovered ? "scale-110" : ""}`;

function IconStone({
  Icon,
  tone,
  className,
}: {
  Icon: LucideIcon;
  tone: keyof typeof TONES;
  className: string;
}) {
  const { edge, icon } = TONES[tone];
  return (
    <svg viewBox="0 0 32 40" aria-hidden="true" className={className}>
      <path d={STONE} strokeWidth={6} className="fill-page stroke-page" />
      <path
        d={STONE}
        strokeWidth={2.5}
        strokeLinejoin="round"
        className={edge}
      />
      <Icon x={7.5} y={8.5} width={17} height={17} className={icon} />
    </svg>
  );
}

export function ItemStone({ item, ...state }: State & { item: Item }) {
  const { Icon, tone } = look(item);
  return (
    <IconStone
      Icon={Icon}
      tone={state.selected ? "selected" : state.seen ? "seen" : tone}
      className={`h-[35px] w-7 ${grow(state)}`}
    />
  );
}

export function StopStone({ stop, ...state }: State & { stop: StopLook }) {
  const size = `h-10 w-8 ${grow(state)}`;
  const { selected, seen } = state;
  if (stop.role === "start") {
    return (
      <IconStone
        Icon={CircleDot}
        tone={selected ? "selected" : seen ? "seen" : "pine"}
        className={size}
      />
    );
  }
  if (stop.number === null) {
    const { Icon, tone } = look(stop);
    return (
      <IconStone
        Icon={Icon}
        tone={selected ? "selected" : seen ? "seen" : tone}
        className={size}
      />
    );
  }
  const solid = !selected && !seen;
  const ink = selected ? "fill-on-selected" : solid ? "fill-page" : "fill-pine";
  return (
    <svg viewBox="0 0 32 40" aria-hidden="true" className={size}>
      <path d={STONE} strokeWidth={6} className="fill-page stroke-page" />
      <path
        d={STONE}
        strokeWidth={2.5}
        className={
          solid
            ? "fill-pine stroke-pine"
            : TONES[selected ? "selected" : "seen"].edge
        }
      />
      <text
        x={16}
        y={24}
        textAnchor="middle"
        className={`font-heading text-[18px] font-extrabold ${ink}`}
      >
        {stop.number}
      </text>
      {/* A band at the base: thin for a night's stay, thick for the end of the journey. */}
      {stop.role === "end" ? (
        <rect x={3} y={32} width={26} height={5} className={ink} />
      ) : (
        stop.nights > 0 && (
          <rect
            x={3}
            y={34}
            width={26}
            height={2.5}
            opacity={0.6}
            className={ink}
          />
        )
      )}
    </svg>
  );
}

export interface MarkerProps extends State {
  onSelect: () => void;
  onHover: (over: boolean) => void;
}

const hoverHandlers = (onHover: (over: boolean) => void) => ({
  onMouseEnter: () => onHover(true),
  onMouseLeave: () => onHover(false),
  onFocus: () => onHover(true),
  onBlur: () => onHover(false),
});

const MARKER =
  "relative flex min-h-11 min-w-11 cursor-pointer items-end justify-center";
// Outlined in the page colour, so a name stays readable over roads and relief.
const NAME =
  "text-ink pointer-events-none absolute top-1/2 -translate-y-1/2 text-sm leading-tight whitespace-nowrap [paint-order:stroke] [-webkit-text-stroke:4px_var(--page)]";
const SIDES = { left: "right-full text-right", right: "left-full text-left" };

export const roleLabel = (stop: StopLook) =>
  stop.role === "start"
    ? "Start"
    : stop.nights > 0
      ? nightsLabel(stop.nights)
      : stop.role === "end"
        ? "End"
        : "Pass through";

export function StopMarker({
  stop,
  onSelect,
  onHover,
  ...state
}: MarkerProps & { stop: StopView }) {
  const place =
    stop.role === "start"
      ? "Start"
      : stop.number === null
        ? "Pass-through stop"
        : `Stop ${stop.number}`;
  return (
    <button
      type="button"
      aria-pressed={state.selected}
      aria-label={`${place}: ${stop.name}`}
      onClick={onSelect}
      {...hoverHandlers(onHover)}
      className={MARKER}
    >
      <StopStone stop={stop} {...state} />
      <span className={`${NAME} ${SIDES[stop.nameSide]}`}>
        <span className="block text-base font-bold">{stop.name}</span>
        {roleLabel(stop)}
      </span>
    </button>
  );
}

export function ItemMarker({
  item,
  named = false,
  side = "right",
  onSelect,
  onHover,
  ...state
}: MarkerProps & {
  item: Item;
  /** Show the name all the time, for maps with few places. */
  named?: boolean;
  side?: keyof typeof SIDES;
}) {
  return (
    <button
      type="button"
      aria-pressed={state.selected}
      aria-label={`${KIND_LABELS[item.kind]}: ${item.name}`}
      onClick={onSelect}
      {...hoverHandlers(onHover)}
      className={MARKER}
    >
      <ItemStone item={item} {...state} />
      {(named || state.selected || state.hovered || item.kind === "pass") && (
        <span className={`${NAME} ${SIDES[side]} font-medium`}>
          {item.name}
        </span>
      )}
    </button>
  );
}

/** The place a map is about. There is nothing to open, so it isn't a button. */
export function HereMarker({ name }: { name: string }) {
  return (
    <div className="pointer-events-none relative">
      <IconStone Icon={Building2} tone="here" className="h-10 w-8" />
      <span className={`${NAME} ${SIDES.left} text-base font-bold`}>
        {name}
      </span>
    </div>
  );
}
