import {
  createContext,
  memo,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode, RefObject } from "react";
import { BOARD, MARGIN, REACH, SQ, frontFor } from "./trenchFront";
import type { Sandbag } from "./trenchFront";
import { ShellHole } from "./ShellHole";
import "./WorldTrenches.css";
import drawingStyles from "./WorldTrenches.css?raw";
import { inline } from "../../utils/inlineImage";

/**
 * Sandbags laid in courses: burlap bags plumped in the middle, their tied
 * ends pinched, a seam down each, lit from above
 */
function Sandbags({ bags }: { bags: Sandbag[] }) {
  return (
    <>
      {bags.map((b, i) => {
        const w = b.w / 2;
        const h = b.h / 2;
        // Fatter bags bulge, thinner ones lie flat; the fill sags to one end
        const top = 0.9 + b.plump * 0.3;
        const lo = b.slump > 0 ? 1 + b.slump * 0.18 : 1;
        const ro = b.slump < 0 ? 1 - b.slump * 0.18 : 1;
        const body = `M${-w * 0.96} ${-h * 0.2 * lo} Q${-w * 1.02} ${-h * 0.95 * lo} ${-w * 0.6} ${-h * 0.98 * lo} Q0 ${-h * (1.04 + top * 0.18)} ${w * 0.6} ${-h * 0.98 * ro} Q${w * 1.02} ${-h * 0.95 * ro} ${w * 0.96} ${-h * 0.2 * ro} Q${w * 1.1} ${h * 0.35} ${w * 0.9} ${h * 0.72} Q${w * 0.5} ${h * 1.08} 0 ${h * 1.04} Q${-w * 0.5} ${h * 1.08} ${-w * 0.9} ${h * 0.72} Q${-w * 1.1} ${h * 0.35} ${-w * 0.96} ${-h * 0.2 * lo} Z`;
        // Fresh sacking is pale and warm, old sacking dark, grey, and filthy
        // Fresh sacking is pale and warm, old sacking dark and filthy: a
        // wash over the burlap, so each bag needs no filter of its own
        const grime = `rgba(18, 14, 8, ${(0.08 + b.wear * 0.45).toFixed(2)})`;
        const warmth = `rgba(150, 105, 40, ${(b.tone * 0.14).toFixed(2)})`;
        const crease =
          b.creases < 0.33
            ? `M${-w * 0.55} ${-h * 0.5} Q${-w * 0.1} ${-h * 0.15} ${w * 0.2} ${-h * 0.62} M${w * 0.1} ${h * 0.55} Q${w * 0.45} ${h * 0.2} ${w * 0.7} ${h * 0.45}`
            : b.creases < 0.66
              ? `M${-w * 0.2} ${-h * 0.75} Q${-w * 0.05} ${-h * 0.1} ${-w * 0.3} ${h * 0.6} M${w * 0.35} ${-h * 0.6} Q${w * 0.55} ${-h * 0.1} ${w * 0.4} ${h * 0.4}`
              : `M${-w * 0.7} ${-h * 0.1} Q${-w * 0.3} ${-h * 0.45} ${w * 0.05} ${-h * 0.2} Q${w * 0.4} ${h * 0.05} ${w * 0.75} ${-h * 0.25}`;
        return (
          <g
            key={i}
            transform={`translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${b.tilt.toFixed(1)})`}
          >
            <ellipse
              cx={w * 0.08}
              cy={h * 0.95}
              rx={w * 1.02}
              ry={h * 0.35}
              className="sandbag-cast"
            />
            <path d={body} className="sandbag" />
            <path d={body} fill={warmth} />
            <path d={body} fill={grime} />
            {b.mud.map((m, k) => (
              <ellipse
                key={k}
                cx={m.x * w}
                cy={m.y * h}
                rx={m.r * w}
                ry={m.r * h * 0.8}
                className="sandbag-mud"
              />
            ))}
            <path d={body} className="sandbag-shade" />
            <path d={crease} className="sandbag-crease" />
            <path
              d={`M${-w * 0.78} ${h * 0.05} Q0 ${h * 0.3} ${w * 0.78} ${h * 0.05}`}
              className="sandbag-seam"
            />
            {b.split && (
              <>
                <path
                  d={`M${-w * 0.2} ${h * 0.12} Q${w * 0.05} ${h * 0.5} ${w * 0.35} ${h * 0.15} Q${w * 0.1} ${h * 0.3} ${-w * 0.2} ${h * 0.12} Z`}
                  className="sandbag-split"
                />
                <path
                  d={`M${-w * 0.1} ${h * 0.4} q${w * 0.2} ${h * 0.6} ${w * 0.5} ${h * 0.75} q${-w * 0.3} ${h * 0.1} ${-w * 0.55} ${-h * 0.15} Z`}
                  className="sandbag-spill"
                />
              </>
            )}
            <path
              d={`M${-w * 0.92} ${-h * 0.7} q${-w * 0.14} ${-h * 0.25} ${-w * 0.2} ${-h * 0.05} M${w * 0.92} ${-h * 0.7} q${w * 0.14} ${-h * 0.25} ${w * 0.2} ${-h * 0.05}`}
              className="sandbag-ears"
            />
            <path
              d={`M${-w * 0.5} ${-h * 0.82} Q0 ${-h * 1.04} ${w * 0.45} ${-h * 0.84}`}
              className="sandbag-light"
              strokeOpacity={(0.35 * (1 - b.wear * 0.7)).toFixed(2)}
            />
          </g>
        );
      })}
    </>
  );
}

/** A photographic texture from the front, tiled across whatever it fills, at a size in the drawing's units */
function PhotoPattern({
  id,
  file,
  size,
  shade = 0,
}: {
  id: string;
  file: string;
  size: number;
  /** How much darker than the photograph, 0 to 1, baked into the tile so the shapes it fills need no filter */
  shade?: number;
}) {
  return (
    <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
      <image
        href={`${TEXTURES}${file}.jpg`}
        width={size}
        height={size}
        preserveAspectRatio="none"
      />
      {shade > 0 && (
        <rect width={size} height={size} fill="#000" fillOpacity={shade} />
      )}
    </pattern>
  );
}

const TEXTURES = `${import.meta.env.BASE_URL}textures/trenches/`;

/** The turned-earth texture and the shell hole shading the front is drawn with */
function EarthDefs() {
  return (
    <defs>
      <filter id="wt-soil" x="0" y="0" width="100%" height="100%">
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.09"
          numOctaves="4"
          seed="5"
          stitchTiles="stitch"
          result="n"
        />
        <feDiffuseLighting
          in="n"
          surfaceScale="3"
          diffuseConstant="1"
          lightingColor="#fff"
          result="lit"
        >
          <feDistantLight azimuth="235" elevation="40" />
        </feDiffuseLighting>
        <feFlood floodColor="#4a3824" result="base" />
        <feComposite
          in="lit"
          in2="base"
          operator="arithmetic"
          k1="1"
          k2="0"
          k3="0.1"
          k4="0"
        />
      </filter>
      <pattern
        id="wt-earth"
        width="140"
        height="140"
        patternUnits="userSpaceOnUse"
      >
        <rect width="140" height="140" filter="url(#wt-soil)" />
      </pattern>
      <linearGradient id="wt-burlap" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#b8a679" />
        <stop offset="0.45" stopColor="#8f7d55" />
        <stop offset="1" stopColor="#5b4d31" />
      </linearGradient>
      <pattern id="wt-weave" width="3" height="3" patternUnits="userSpaceOnUse">
        <path d="M0 1.5 H3 M1.5 0 V3" stroke="#3b301d" strokeWidth="0.5" />
      </pattern>
      <linearGradient id="wt-plank" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#8a6a42" />
        <stop offset="0.5" stopColor="#7a5c37" />
        <stop offset="1" stopColor="#5f4628" />
      </linearGradient>
      <linearGradient id="wt-depth" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#000" stopOpacity="0" />
        <stop offset="0.5" stopColor="#000" stopOpacity="0.25" />
        <stop offset="1" stopColor="#000" stopOpacity="0.65" />
      </linearGradient>
      <filter id="wt-soft" x="-5%" y="-50%" width="110%" height="200%">
        <feGaussianBlur stdDeviation="5" />
      </filter>
      <PhotoPattern id="tx-mud" file="mud" size={240} />
      <PhotoPattern id="tx-mud-deep" file="mud" size={240} shade={0.55} />
      <PhotoPattern id="tx-soil" file="soil" size={180} />
      <PhotoPattern id="tx-soil-shade" file="soil" size={180} shade={0.3} />
      <PhotoPattern id="tx-planks" file="planks" size={110} />
      <PhotoPattern id="tx-planks-shade" file="planks" size={110} shade={0.2} />
      <PhotoPattern id="tx-duck" file="duckboards" size={90} />
      <PhotoPattern
        id="tx-duck-shade"
        file="duckboards"
        size={90}
        shade={0.25}
      />
      <PhotoPattern id="tx-hessian" file="hessian" size={30} />
      <PhotoPattern id="tx-mud-bank" file="mud" size={400} shade={0.08} />
      <radialGradient id="wt-shade" cx="0.42" cy="0.22" r="0.85">
        <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
        <stop offset="0.45" stopColor="#000" stopOpacity="0" />
        <stop offset="0.8" stopColor="#000" stopOpacity="0.4" />
        <stop offset="1" stopColor="#000" stopOpacity="0.7" />
      </radialGradient>
      <radialGradient id="wt-crater">
        <stop offset="0" stopColor="#3a3f3e" />
        <stop offset="0.45" stopColor="#2c2a24" />
        <stop offset="0.62" stopColor="#2a1d12" />
        <stop offset="0.8" stopColor="#6b5236" />
        <stop offset="1" stopColor="#6b5236" stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

/** How many squares of ground are in sight either side of the board */
interface Sight {
  left: number;
  right: number;
}
const WHOLE_FRONT: Sight = { left: REACH / SQ, right: REACH / SQ };
const SightContext = createContext(WHOLE_FRONT);

/**
 * The drawing turned into a single image once it is on the page. The front
 * never changes, and one image costs every later frame far less than the
 * thousands of shapes it is drawn with. Only the ground in sight is in it, as
 * the browser holds all of an image in memory, seen or not.
 */
function useBaked(ref: RefObject<SVGSVGElement | null>, flipped: boolean) {
  const sight = useContext(SightContext);
  const [baked, setBaked] = useState<{
    flipped: boolean;
    sight: Sight;
    url: string;
  }>();

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    let cancelled = false;
    let url: string | undefined;
    const copy = svg.cloneNode(true) as SVGSVGElement;
    const box = svg.getBoundingClientRect();
    const squaresInSight = BOARD / SQ + sight.left + sight.right;
    const squaresDrawn = (BOARD + REACH * 2) / SQ;
    // Inside an image the page's stylesheets no longer reach it, so it
    // carries its own, and its own size in place of the page's layout
    copy.removeAttribute("class");
    copy.removeAttribute("style");
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.setAttribute(
      "width",
      String(Math.round((box.width * squaresInSight) / squaresDrawn)),
    );
    copy.setAttribute("height", String(Math.round(box.height)));
    copy.setAttribute(
      "viewBox",
      `${-sight.left * SQ} 0 ${squaresInSight * SQ} ${BOARD + MARGIN * 2}`,
    );
    const style = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "style",
    );
    style.textContent = drawingStyles;
    copy.prepend(style);
    Promise.all(
      [...copy.querySelectorAll("image")].map(async (image) =>
        image.setAttribute("href", await inline(image.getAttribute("href")!)),
      ),
    )
      .then(() => {
        const drawing = new XMLSerializer().serializeToString(copy);
        url = URL.createObjectURL(
          new Blob([drawing], { type: "image/svg+xml" }),
        );
        const image = new Image();
        image.src = url;
        return image.decode();
      })
      .then(() => {
        if (!cancelled && url) setBaked({ flipped, sight, url });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [ref, flipped, sight]);

  return baked?.flipped === flipped && baked.sight === sight
    ? baked.url
    : undefined;
}

const viewBox = `${-REACH} 0 ${BOARD + REACH * 2} ${BOARD + MARGIN * 2}`;
const placement = {
  "--reach": REACH / SQ,
  "--margin": MARGIN / SQ,
} as React.CSSProperties;

/** Squares of ground kept past each edge of the screen, for when the board shakes */
const SPARE = 1;

/** How many squares of ground show on the screen either side of the board */
function useGroundInSight(ref: RefObject<HTMLElement | null>, reach: number) {
  const [sight, setSight] = useState({ left: reach, right: reach });
  useLayoutEffect(() => {
    const board = ref.current?.parentElement;
    if (!board) return;
    const look = () => {
      const box = board.getBoundingClientRect();
      const square = box.width / 8;
      const squares = (px: number) =>
        Math.min(reach, Math.max(0, Math.ceil(px / square)) + SPARE);
      const left = squares(box.left);
      const right = squares(window.innerWidth - box.right);
      setSight((was) =>
        was.left === left && was.right === right ? was : { left, right },
      );
    };
    look();
    const watcher = new ResizeObserver(look);
    // Whatever holds the board moves it over as things are added beside it
    for (let el: HTMLElement | null = board; el; el = el.parentElement) {
      watcher.observe(el);
    }
    window.addEventListener("resize", look);
    return () => {
      watcher.disconnect();
      window.removeEventListener("resize", look);
    };
  }, [ref, reach]);
  return sight;
}

/** The stretch of the front that is on the screen, so the miles past it take up no memory */
function FrontInSight({
  className = "",
  reach = REACH / SQ,
  children,
}: {
  className?: string;
  /** How many squares past the board there is anything to see */
  reach?: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const sight = useGroundInSight(ref, reach);
  return (
    <div
      ref={ref}
      className={`front-in-sight ${className}`}
      style={
        {
          ...placement,
          "--sight-left": sight.left,
          "--sight-right": sight.right,
        } as React.CSSProperties
      }
      aria-hidden
    >
      <SightContext value={sight}>{children}</SightContext>
    </div>
  );
}

function BakedFront({ url }: { url: string }) {
  return (
    <img className="world-trenches-baked" src={url} alt="" draggable={false} />
  );
}

/**
 * The front running on off both sides of the board: the same trench lines
 * zigzagging away into the distance, communication trenches between them,
 * wire and shell holes across no man's land, so the board is one stretch of
 * a war that goes on out of sight
 */
function WorldTrenchesLayer({ flipped }: { flipped: boolean }) {
  const scene = useMemo(() => frontFor(flipped), [flipped]);
  const ref = useRef<SVGSVGElement>(null);
  const baked = useBaked(ref, flipped);

  if (baked) return <BakedFront url={baked} />;
  return (
    <svg
      ref={ref}
      className="world-trenches"
      viewBox={viewBox}
      preserveAspectRatio="none"
    >
      <EarthDefs />
      {scene.comms.map((d, i) => (
        <g key={`c${i}`}>
          <path d={d} className="comms-cut" />
          <path d={d} className="comms-floor" />
        </g>
      ))}
      {scene.lines.map((line) => (
        <g key={line.key}>
          {line.farWorks.heap && (
            <>
              <path d={line.farWorks.heap} className="spoil" />
              <path d={line.farWorks.heap} className="earth-texture" />
            </>
          )}
          <clipPath id={`wt-inside-${line.key}`}>
            <path d={line.outline} />
          </clipPath>
          <path d={line.outline} className="cut-floor" />
          <path d={line.outline} className="earth-texture cut-ground" />
          <path d={line.centre} className="duckboard-bed" />
          <path
            d={line.centre}
            className="duckboard-rail"
            transform="translate(0 -9)"
          />
          <path
            d={line.centre}
            className="duckboard-rail"
            transform="translate(0 9)"
          />
          <path d={line.slats[0]} className="slats" />
          <path d={line.slats[1]} className="slats slats-dark" />
          {line.water.map((w, i) => (
            <ellipse
              key={i}
              cx={w.x}
              cy={w.y}
              rx={w.rx}
              ry={w.ry}
              className="trench-water"
            />
          ))}
          <path d={line.farWall} className="far-wall" />
          <path d={line.farWall} className="earth-texture" />
          <path d={line.boardsLight} className="planks" />
          <path d={line.wattle} className="planks planks-dark" />
          <path d={line.stakes} className="stakes" />
          {/* Darker the deeper the wall goes, out of the light */}
          <path d={line.farWall} fill="url(#wt-depth)" />
          <g clipPath={`url(#wt-inside-${line.key})`}>
            <path d={line.outline} className="trench-occlusion" />
          </g>
        </g>
      ))}
      {scene.wire.coils.map((d, i) => (
        <path key={`w${i}`} d={d} className="world-wire" />
      ))}
      {scene.wire.posts.map((p, i) => (
        <rect
          key={`p${i}`}
          x={p.x - 2.5}
          y={p.y - 9}
          width={5}
          height={14}
          className="world-post"
        />
      ))}
    </svg>
  );
}

/** Every sandbag along the front, over the shell holes, and in front of the enemy's men in their trenches */
function WorldTrenchesFrontLayer({ flipped }: { flipped: boolean }) {
  const scene = useMemo(() => frontFor(flipped), [flipped]);
  const ref = useRef<SVGSVGElement>(null);
  const baked = useBaked(ref, flipped);

  if (baked) return <BakedFront url={baked} />;
  return (
    <svg
      ref={ref}
      className="world-trenches"
      viewBox={viewBox}
      preserveAspectRatio="none"
    >
      <EarthDefs />
      {scene.lines.map((line) => (
        <g key={line.key}>
          {/* Piled along the lip, over the edge of the cut and the shell holes beside it */}
          <Sandbags bags={line.farWorks.bags} />
          <Sandbags bags={line.nearBags} />
        </g>
      ))}
    </svg>
  );
}

/**
 * The earth bank in front of each enemy line, hiding the men in it from the
 * waist down. It runs only across the board, where men stand, thinning out
 * just past each edge, and lies under the craters, wire, and sandbags.
 */
function WorldTrenchesBankLayer({ flipped }: { flipped: boolean }) {
  const scene = useMemo(() => frontFor(flipped), [flipped]);
  const ref = useRef<SVGSVGElement>(null);
  const baked = useBaked(ref, flipped);

  if (baked) return <BakedFront url={baked} />;
  return (
    <svg
      ref={ref}
      className="world-trenches"
      viewBox={viewBox}
      preserveAspectRatio="none"
    >
      <EarthDefs />
      <defs>
        <linearGradient
          id="wt-bank-sides"
          gradientUnits="userSpaceOnUse"
          x1={-BANK_REACH}
          x2={BOARD + BANK_REACH}
        >
          <stop offset="0" stopColor="#000" />
          <stop
            offset={BANK_FADE / (BOARD + BANK_REACH * 2)}
            stopColor="#fff"
          />
          <stop
            offset={1 - BANK_FADE / (BOARD + BANK_REACH * 2)}
            stopColor="#fff"
          />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
        <mask id="wt-bank-board" maskUnits="userSpaceOnUse">
          <rect
            x={-BANK_REACH}
            y={0}
            width={BOARD + BANK_REACH * 2}
            height={BOARD + MARGIN * 2}
            fill="url(#wt-bank-sides)"
          />
        </mask>
      </defs>
      <g mask="url(#wt-bank-board)">
        {scene.lines
          .filter((line) => line.nearBags.length > 0)
          .flatMap((line) =>
            line.bankBands.map((band, i) => (
              <path
                key={`${line.key}-${i}`}
                d={band.d}
                className="near-bank"
                fillOpacity={band.opacity}
              />
            )),
          )}
      </g>
    </svg>
  );
}

/** How far past the board's edges the bank reaches, and over how much of that it thins away */
const BANK_REACH = 60;
const BANK_FADE = 50;

/** The shell holes, by seed, that a trench line is dug through or heaped over, where no rain rings would show */
function underTheLines(scene: ReturnType<typeof frontFor>): Set<number> {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return new Set();
  const ground = scene.lines.flatMap((line) => [
    new Path2D(line.outline),
    ...(line.farWorks.heap ? [new Path2D(line.farWorks.heap)] : []),
  ]);
  const covered = (x: number, y: number) =>
    ground.some((shape) => ctx.isPointInPath(shape, x, y));
  return new Set(
    scene.craters
      .filter((c) =>
        [
          [0, 0],
          [c.r, 0],
          [-c.r, 0],
          [0, c.r],
          [0, -c.r],
        ].some(([dx, dy]) => covered(c.x + dx, c.y + dy)),
      )
      .map((c) => c.seed),
  );
}

/** The shell holes pocking the ground off the board, under the trench lines */
function WorldCratersLayer({ flipped }: { flipped: boolean }) {
  const scene = useMemo(() => frontFor(flipped), [flipped]);
  const hidden = useMemo(() => underTheLines(scene), [scene]);
  const width = BOARD + REACH * 2;
  const height = BOARD + MARGIN * 2;
  return (
    <div className="world-trenches">
      {scene.craters.map((c) => (
        <ShellHole
          key={c.seed}
          seed={c.seed}
          rippling={!hidden.has(c.seed)}
          style={{
            left: `${((c.x - c.r + REACH) / width) * 100}%`,
            top: `${((c.y - c.r) / height) * 100}%`,
            width: `${((c.r * 2) / width) * 100}%`,
            height: `${((c.r * 2) / height) * 100}%`,
          }}
        />
      ))}
    </div>
  );
}

// The front only changes when the board turns round, so these skip the
// game's many re-renders a second

/** The shell holes and the trench lines cut through them, under everyone */
export const WorldGround = memo(({ flipped }: { flipped: boolean }) => (
  <FrontInSight>
    <WorldCratersLayer flipped={flipped} />
    <WorldTrenchesLayer flipped={flipped} />
  </FrontInSight>
));

export const WorldTrenchesFront = memo(({ flipped }: { flipped: boolean }) => (
  <FrontInSight className="world-trenches-front">
    <WorldTrenchesFrontLayer flipped={flipped} />
  </FrontInSight>
));

export const WorldTrenchesBank = memo(({ flipped }: { flipped: boolean }) => (
  <FrontInSight
    className="world-trenches-bank"
    reach={Math.ceil(BANK_REACH / SQ)}
  >
    <WorldTrenchesBankLayer flipped={flipped} />
  </FrontInSight>
));
