import { cn } from "@/lib/utils";
import { LOGO_PATHS } from "./icons/generated";

/** What the mascot is doing: greeting, no agent running, an agent busy, an agent finished. */
export type Mood = "hello" | "sleep" | "work" | "done";

const [, , ORANGE, AMBER, VISOR, EYES, LEAF_LIGHT, LEAF_DARK] = LOGO_PATHS;
/** The logo's dark outline. */
const INK = "#41012b";
/** The body without the notch the logo cuts for its front leg, so the legs can move. */
const BODY =
  "M593 486 C680 470 700 470 700 470 C870 457 931 505 964 595 Q1000 700 1000 794 Q1004 872 921 927 Q850 975 721 1000 C637 1024 546 1049 484 1049 Q468 1049 448 1035 Q365 981 309 930 C276 900 270 884 279 805 Q295 684 319 618 C345 540 444 521 593 486Z";
/** Fills the same notch in the amber, for when no leg sits over it. */
const AMBER_FILL = "M825 946 Q885 900 925 924 Q885 942 825 946Z";
const STEM = "M600 420 L700 405 L706 492 Q708 501 695 503 L617 517 Q599 521 598 509Z";

function BackLeg({ color, rim = 0 }: { color: string; rim?: number }) {
  return (
    <ellipse
      className="leg-back"
      cx="318"
      cy="1036"
      rx={98 + rim}
      ry={62 + rim}
      transform="rotate(-42 318 1036)"
      fill={color}
    />
  );
}

function FrontLeg({ color, rim = 0 }: { color: string; rim?: number }) {
  return (
    <ellipse
      className="leg-front"
      cx="838"
      cy="1022"
      rx={128 + rim}
      ry={78 + rim}
      transform="rotate(-47 838 1022)"
      fill={color}
    />
  );
}

/** A leg that bends at the hip and knee, for running. The near leg is drawn over the body, the far one behind. */
function RunLeg({ side, color, rim = 0 }: { side: "near" | "far"; color: string; rim?: number }) {
  return (
    <g transform={side === "near" ? "translate(622 1008)" : "translate(668 990)"}>
      <g className={`thigh ${side}`} fill={color} stroke={color} strokeWidth={104 + rim * 2}>
        <path d="M0 0V115" />
        <g transform="translate(0 115)">
          <g className={`shin ${side}`}>
            <path d="M0 0V90" />
            <ellipse cx="42" cy="106" rx={118 + rim} ry={70 + rim} stroke="none" />
          </g>
        </g>
      </g>
    </g>
  );
}

function Eyes({ mood }: { mood: Mood }) {
  if (mood === "sleep")
    return <path d="M632 776 Q690 836 748 752M862 716 Q902 762 936 690" strokeWidth="32" />;
  if (mood === "done")
    return <path d="M630 818 Q676 690 750 780M856 750 Q888 632 938 712" strokeWidth="38" />;
  return <path d={EYES} fill="#fdf3d4" stroke="none" />;
}

/**
 * Daichi's mascot in a mood, drawn from the logo's own shapes with the legs, leaves and eyes free
 * to move (`mascot.css`). `coin` puts a coin in front of it (the money screens).
 */
export function Mascot({
  mood = "hello",
  size = 128,
  coin,
  className,
}: {
  mood?: Mood;
  size?: number;
  coin?: boolean;
  className?: string;
}) {
  const runs = mood === "work";
  return (
    <svg
      width={size}
      height={size}
      viewBox="60 20 1120 1130"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("mascot shrink-0 overflow-visible", className)}
      data-mood={mood}
      aria-hidden
    >
      {coin ? (
        <g>
          <circle cx="1240" cy="702" r="172" fill="var(--rim)" />
          <circle cx="1240" cy="702" r="153" fill={INK} />
          <circle cx="1240" cy="702" r="122" fill="#fcaa39" />
          <path d="M1240 580a122 122 0 0 1 0 244 156 156 0 0 0 0-244" fill="#f55b10" />
          <path d="M1211 645v114" stroke={INK} strokeWidth="34" />
        </g>
      ) : null}
      {runs ? (
        <g fill="var(--faint)">
          <circle className="dust" cx="330" cy="1180" r="62" />
          <circle className="dust" cx="330" cy="1180" r="46" />
        </g>
      ) : null}
      <g className="all">
        <g stroke="var(--rim)">
          {runs ? (
            <>
              <RunLeg side="far" color="var(--rim)" rim={24} />
              <RunLeg side="near" color="var(--rim)" rim={24} />
            </>
          ) : (
            <>
              <BackLeg color="var(--rim)" rim={24} />
              <FrontLeg color="var(--rim)" rim={24} />
            </>
          )}
          <path className="leaves" d={LEAF_LIGHT + LEAF_DARK} fill="var(--rim)" strokeWidth="106" />
          <path d={BODY} fill="var(--rim)" strokeWidth="98" />
        </g>
        {runs ? <RunLeg side="far" color={INK} /> : <BackLeg color={INK} />}
        <g className="leaves">
          <path d={LEAF_LIGHT + LEAF_DARK} fill={INK} stroke={INK} strokeWidth="58" />
          <path d={LEAF_LIGHT} fill="#aaf1a6" />
          <path d={LEAF_DARK} fill="#3bc376" />
        </g>
        <path d={BODY} fill={INK} stroke={INK} strokeWidth="50" />
        <path d={BODY} fill="#dc2414" />
        <path d={ORANGE} fill="#f55b10" />
        <path d={STEM} fill={INK} />
        <path d={AMBER} fill="#fcaa39" />
        {runs ? <path d={AMBER_FILL} fill="#fcaa39" /> : null}
        <path d={VISOR} fill={INK} />
        <g className="eyes" fill="none" stroke="#fdf3d4">
          <Eyes mood={mood} />
        </g>
        {runs ? <RunLeg side="near" color={INK} /> : <FrontLeg color={INK} />}
      </g>
      {mood === "sleep" ? (
        <g fill="none" stroke="var(--faint)" strokeWidth="26">
          <path className="zed" d="M1040 420h110l-110 120h110" />
          <path className="zed" d="M1130 250h80l-80 90h80" />
        </g>
      ) : null}
    </svg>
  );
}
