import { useMagnet } from "../lib/motion.js";

/** Heading revealed line by line. */
export const Lines = ({ lines, className = "", as: Tag = "h2" }) => (
  <Tag className={`display ${className}`}>
    {lines.map((l, i) => (
      <span key={i} data-line style={{ "--i": i }}>
        <span>{l}</span>
      </span>
    ))}
  </Tag>
);

/** Primary action. Renders a link; `magnetic` makes it lean toward the pointer. */
export function Button({ as: Tag = "a", className = "", magnetic = false, tone = "sun", children, ...rest }) {
  const ref = useMagnet(magnetic ? 0.25 : 0);
  const tones = {
    sun: { "--btn": "#ffb071", "--btn-hover": "#e8f2ee" },
    ink: { "--btn": "#04222b", "--btn-hover": "#1c7f72" },
  };
  return (
    <Tag ref={ref} style={tones[tone]} className={`btn ${tone === "ink" ? "text-foam" : "text-ink"} ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

/** Curved seam: the next section washes up over the previous one. */
export const Swash = ({ className = "", flip = false }) => (
  <svg aria-hidden="true" viewBox="0 0 1440 120" preserveAspectRatio="none" className={`absolute inset-x-0 bottom-full z-0 -mb-px h-[7vw] max-h-32 w-full fill-current ${flip ? "-scale-x-100" : ""} ${className}`}>
    <path d="M0 120V74C180 18 330 4 520 34s300 74 520 58 300-62 400-70v98z" />
  </svg>
);
