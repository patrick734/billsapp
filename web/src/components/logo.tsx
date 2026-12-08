import { SITE } from "@/config/site";

/** The Bills mark: a receipt (yellow) with a paid tick (sky). Drawn on a 64 grid; the cut-outs use the panel colour. */
export const YELLOW = "#FACC15";
export const SKY = "#38BDF8";
export const CUT = "#0A0D10";
export const MARK: [string, string][] = [
  ["M12 4h40v54l-7-5-6.5 5-6.5-5-6.5 5-6.5-5-7 5z", YELLOW],
  ["M20 13h24v5H20zM20 23h24v5H20zM20 33h12v5H20z", CUT],
  ["M47 30.5a14.5 14.5 0 1 1 0 29a14.5 14.5 0 1 1 0-29z", CUT],
  ["M47 33a12 12 0 1 1 0 24a12 12 0 1 1 0-24z", SKY],
  ["M40.5 45.5l2.5-2.5 2.5 2.5 6-6 2.5 2.5-8.5 8.5z", CUT],
];

export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" style={glow ? { filter: "drop-shadow(0 0 10px rgba(250,204,21,0.35))" } : undefined}>
      {MARK.map(([d, fill], i) => (
        <path key={i} d={d} fill={fill} />
      ))}
    </svg>
  );
}

/** The brand name as a logo, in yellow. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-semibold tracking-tight text-gold ${className}`}>{SITE.brand.name}</span>;
}
