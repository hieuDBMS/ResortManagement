import { NightSnow } from "@/festive/themes/christmas/snow";

/**
 * Christmas night in Tây Ninh: núi Bà Đen with a star on its peak, sugar palms, wooden
 * houses by the pond, and a tree in the garden. Everything that matters is on the
 * right, which is the part a phone shows. Horizon at y = 138 of 200, as in
 * christmas.css.
 */
export function Scene() {
  return (
    <>
      <svg viewBox="0 0 800 200" className={PICTURE}>
        <Sky />
        <Mountain />
        <Fields />
        <SugarPalm x={452} y={74} />
        <SugarPalm x={476} y={88} />
        <SugarPalm x={424} y={96} />
        <House x={536} y={146} />
        <House x={612} y={150} />
        <Pond />
        <Garden />
      </svg>
      <svg viewBox="0 0 800 200" className={`${PICTURE} festive-twinkle`}>
        <Glow every={0} />
      </svg>
      <svg
        viewBox="0 0 800 200"
        className={`${PICTURE} festive-twinkle festive-twinkle-late`}
      >
        <Glow every={1} />
      </svg>
      <NightSnow />
    </>
  );
}

/** As high as its box and held to the right; a narrow box cuts off the left. */
const PICTURE = "absolute right-0 bottom-0 h-full w-auto max-w-none";

const STARS = [
  [36, 30, 1],
  [92, 62, 0.8],
  [148, 22, 1.1],
  [214, 48, 0.8],
  [268, 18, 0.9],
  [322, 58, 1],
  [388, 28, 0.8],
  [446, 44, 1],
  [508, 20, 0.9],
  [572, 38, 0.8],
  [626, 14, 1],
  [742, 20, 0.8],
];

function Sky() {
  return (
    <g fill="#fff">
      {STARS.map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} opacity={0.75} />
      ))}
      <circle cx="768" cy="38" r="26" fill="#ffe9bd" opacity="0.12" />
      <circle cx="768" cy="38" r="14" fill="#fff0cf" />
      <circle cx="773" cy="34" r="2.6" fill="#ecd6a8" />
      <circle cx="763" cy="43" r="1.8" fill="#ecd6a8" />
    </g>
  );
}

function Mountain() {
  return (
    <>
      {/* The low hills beside it. */}
      <path
        d="M330 138C390 128 420 112 462 108C500 104 520 118 560 138Z"
        fill="#31536c"
      />
      <path
        d="M400 138C470 130 520 116 566 90C604 68 634 50 664 40C674 36 684 37 692 43C722 62 752 88 800 104V138Z"
        fill="#264660"
      />
      {/* Its side in the shade. */}
      <path
        d="M676 37.500C684 37 688 40 692 43C722 62 752 88 800 104V138H724C716 108 690 88 696 66C698 56 684 48 676 37.500Z"
        fill="#1c3750"
      />
      {/* Frost on the peak. */}
      <path
        d="M640 50.500C648 46 656 43 664 40C674 36 684 37 692 43L706 53C700 54 698 50 692 53C686 57 682 50 676 54C670 58 666 50 658 54C652 56 648 50 640 50.500Z"
        fill="#dceaf3"
        opacity="0.9"
      />
      {/* The lit way up. */}
      <g fill="#ffd98a">
        {WAY_UP.map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="1.1" />
        ))}
      </g>
    </>
  );
}

const WAY_UP = [
  [596, 126],
  [606, 117],
  [618, 109],
  [627, 99],
  [637, 90],
  [645, 80],
  [655, 71],
  [662, 62],
];

/** Low round tree tops of slightly different width and height. */
const RUBBER_WOOD = `M0 138${Array.from({ length: 34 }, (_, i) => {
  const width = 12 + ((i * 7) % 9);
  const top = i < 3 ? 2 + i * 2 : 7 + ((i * 5) % 4);
  return `q${width / 2} ${-top} ${width} 0`;
}).join("")}Z`;

function Fields() {
  return (
    <>
      {/* The edge of a rubber wood, far away. */}
      <path d={RUBBER_WOOD} fill="#1b4247" />
      {/* The garden rises to the right. */}
      <path
        d="M470 200C500 170 540 150 620 149C690 148 740 156 800 146V200Z"
        fill="#1d4d42"
      />
    </>
  );
}

/** Cây thốt nốt: a straight trunk and a round head of fans. */
function SugarPalm({ x, y }: { x: number; y: number }) {
  const fans = [-172, -146, -120, -96, -72, -46, -20, 6, 170];
  return (
    <g transform={`translate(${x} ${y})`} fill="#12333c">
      <path d={`M-1.5 0L-2.2 ${144 - y}H2.200L1.5 0Z`} />
      {fans.map((angle) => (
        <path
          key={angle}
          transform={`rotate(${angle})`}
          d="M0 0L8 -.6L11 -5.500L13 -2.800L16.5 -3.600L15.8 -1L18.5 0L15.8 1L16.5 3.600L13 2.800L11 5.500L8 .6Z"
        />
      ))}
    </g>
  );
}

/** A wooden garden house; `x`, `y` is the middle of its floor. */
function House({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-20 0V6M-7 0V6M7 0V6M20 0V6" stroke="#3a2620" strokeWidth="2" />
      <rect x="-21" y="-18" width="42" height="18" fill="#6b4231" />
      <path d="M-21 -12H21M-21 -6H21" stroke="#573426" strokeWidth="0.8" />
      <rect x="-16" y="-14" width="10" height="9" rx="0.8" fill="#ffcf73" />
      <path d="M-11 -14V-5M-16 -9.500H-6" stroke="#6b4231" strokeWidth="1" />
      <rect x="3" y="-14" width="9" height="14" rx="0.8" fill="#ffbf5e" />
      <circle
        cx="7.5"
        cy="-9.5"
        r="2.3"
        fill="none"
        stroke="#2c7a55"
        strokeWidth="1.5"
      />
      <path d="M-28 -16L-15 -35H15L28 -16Z" fill="#4a2c26" />
      <path
        d="M-28 -16L-15 -35H15L28 -16C24 -13.5 21 -20 17 -19C13 -18 12 -24 7 -22C3 -20 1 -25 -4 -23C-9 -21 -10 -18 -15 -19C-20 -20 -23 -13.5 -28 -16Z"
        fill="#eef5fa"
      />
      <rect x="-24" y="-1" width="48" height="2.5" fill="#7d4f3b" />
    </g>
  );
}

function Pond() {
  return (
    <>
      <path
        d="M470 178C496 164 560 162 616 165C660 167 676 176 652 184C622 194 520 196 482 190C466 187 462 182 470 178Z"
        fill="#2a5c70"
      />
      <path
        d="M470 178C496 164 560 162 616 165C660 167 676 176 652 184"
        fill="none"
        stroke="#7fb0b8"
        strokeWidth="1"
        opacity="0.6"
      />
      <g stroke="#ffcf73" strokeWidth="1.6" strokeLinecap="round">
        <path
          d="M520 171H532M523 175H530M517 180H534M541 171H548M540 176H549"
          opacity="0.7"
        />
        <path
          d="M597 171H608M600 175H606M596 181H610M617 172H625M619 177H624"
          opacity="0.7"
        />
      </g>
    </>
  );
}

function Garden() {
  return (
    <>
      {/* The string of lights from the houses to the tree. */}
      <path
        d="M508 131Q536 118 564 131Q574 137 584 135Q612 121 640 135Q690 152 742 122"
        fill="none"
        stroke="#0f2b2b"
        strokeWidth="1"
      />
      <path d="M724 172Q752 162 784 172Q754 181 724 172Z" fill="#e8f1f6" />
      <ChristmasTree />
      <Gift
        x={728}
        y={164}
        width={13}
        height={10}
        color="#d63a3a"
        ribbon="#ffd66e"
      />
      <Gift
        x={770}
        y={165}
        width={11}
        height={9}
        color="#ffc94d"
        ribbon="#c23436"
      />
      <Gift
        x={740}
        y={168}
        width={9}
        height={7}
        color="#f4efe2"
        ribbon="#2c7a55"
      />
      <Snowman />
    </>
  );
}

function ChristmasTree() {
  return (
    <>
      <rect x="752" y="160" width="7" height="12" fill="#4a2c26" />
      <path
        d="M724 163Q742 150 744 134H767Q769 150 787 163Q756 172 724 163Z"
        fill="#1f6b4c"
      />
      <path
        d="M730 143Q745 131 747 116H764Q766 131 781 143Q756 151 730 143Z"
        fill="#267a57"
      />
      <path
        d="M737 122Q749 110 755.5 90Q762 110 774 122Q756 130 737 122Z"
        fill="#2f8b63"
      />
      {/* Snow on the edges of the branches. */}
      <g fill="none" stroke="#e8f1f6" strokeWidth="2.4" strokeLinecap="round">
        <path d="M738 122.500Q744 126 751 125.500M773 122.500Q770 125 766 125.5" />
        <path d="M731 143.500Q738 147.5 745 147M780 143.500Q774 147 767 147.3" />
        <path d="M725 163.500Q735 168 746 167.500M786 163.500Q778 167 770 167.3" />
      </g>
      <path
        d="M744 117Q756 124 769 114M738 138Q756 146 775 133M732 158Q757 166 781 152"
        fill="none"
        stroke="#ffe3a1"
        strokeWidth="1"
        opacity="0.7"
      />
      <Star x={755.5} y={88} size={7} />
    </>
  );
}

function Star({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${size})`}
      d="M0 -1L.26 -.36L.95 -.31L.42 .14L.59 .81L0 .44L-.59 .81L-.42 .14L-.95 -.31L-.26 -.36Z"
      fill="#ffd66e"
    />
  );
}

function Gift(props: {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  ribbon: string;
}) {
  const { x, y, width, height, color, ribbon } = props;
  const middle = width / 2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={width} height={height} rx="1" fill={color} />
      <path d={`M${middle} 0V${height}`} stroke={ribbon} strokeWidth="2" />
      <path
        d={`M${middle} 0q-4 -4 -4 -1.500t4 1.500q4 -4 4 -1.500t-4 1.5`}
        fill="none"
        stroke={ribbon}
        strokeWidth="1.3"
      />
    </g>
  );
}

/** He wears a nón lá, as people here do. */
function Snowman() {
  return (
    <g transform="translate(696 176)">
      <ellipse cx="0" cy="1" rx="15" ry="2.5" fill="#0f2b2b" opacity="0.4" />
      <path
        d="M-9 -13L-17 -19M-15 -17.500L-18 -16M9 -13L16 -20M14.5 -18.500L18 -18.5"
        stroke="#4a2c26"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle cy="-9" r="10.5" fill="#f4f9fc" />
      <circle cy="-24" r="7.5" fill="#fff" />
      <path
        d="M-7 -18.500Q0 -14.5 7 -18.500L7.5 -15.500Q0 -11.5 -7.5 -15.500ZM3 -15L7.5 -14L6.5 -5.500L2.5 -6Z"
        fill="#d63a3a"
      />
      <circle cx="-2.6" cy="-25" r="0.9" fill="#22313a" />
      <circle cx="2.6" cy="-25" r="0.9" fill="#22313a" />
      <path d="M0 -23.500L-6 -21.800L0 -21.800Z" fill="#f08a3c" />
      <path d="M-13.5 -27Q0 -31.5 13.5 -27L0 -39Z" fill="#ecd29a" />
      <path d="M-13.5 -27Q0 -31.5 13.5 -27Q0 -25 -13.5 -27Z" fill="#c9a765" />
      <path
        d="M-9 -30.500Q0 -33.5 9 -30.500M-4.8 -34.500Q0 -36 4.8 -34.5"
        fill="none"
        stroke="#c9a765"
        strokeWidth="0.7"
      />
    </g>
  );
}

const LIGHTS: [x: number, y: number, color: string][] = [
  [522, 125.5, "#ffc94d"],
  [536, 124.5, "#ff8a7a"],
  [550, 125.5, "#8ee6b4"],
  [598, 129.5, "#ffc94d"],
  [612, 128, "#ff8a7a"],
  [626, 129.5, "#8ee6b4"],
  [656, 139.5, "#ffc94d"],
  [676, 141.5, "#ff8a7a"],
  [698, 139.5, "#8ee6b4"],
  [720, 133, "#ffc94d"],
  [749, 119, "#ff8a7a"],
  [762, 118, "#ffc94d"],
  [743, 140, "#ffc94d"],
  [756, 141.5, "#ff8a7a"],
  [769, 137, "#8ee6b4"],
  [737, 160, "#8ee6b4"],
  [752, 162.5, "#ffc94d"],
  [768, 158.5, "#ff8a7a"],
];

/** The bulbs that shine at the same time, and the two stars, which always do. */
function Glow({ every }: { every: 0 | 1 }) {
  return (
    <>
      {LIGHTS.filter((_, i) => i % 2 === every).map(([x, y, color]) => (
        <g key={`${x},${y}`} fill={color}>
          <circle cx={x} cy={y} r="5" opacity="0.3" />
          <circle cx={x} cy={y} r="2" />
        </g>
      ))}
      <circle cx="678" cy="32" r="13" fill="#ffd66e" opacity="0.22" />
      <Star x={678} y={31} size={8} />
      <circle cx="755.5" cy="87" r="11" fill="#ffd66e" opacity="0.22" />
    </>
  );
}
