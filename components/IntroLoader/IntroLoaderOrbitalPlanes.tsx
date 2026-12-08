import { HeroPlaneIcon } from "@/components/landing/HeroPlaneIcon";

const FLIGHTS = [
  { id: "primary", delay: "0s", alt: false },
  { id: "secondary", delay: "-7s", alt: true },
] as const;

/**
 * Two hero-style jets on a soft elliptical route around the IMPACT word.
 * Uses offset-path so heading follows the curve (no spin & stretch).
 */
export function IntroLoaderOrbitalPlanes() {
  return (
    <div className="intro-loader__flight" aria-hidden>
      <div className="intro-loader__flight-track" />
      <div className="intro-loader__flight-track intro-loader__flight-track--glow" />
      {FLIGHTS.map((flight) => (
        <div
          key={flight.id}
          className={`intro-loader__flight-plane${flight.alt ? " intro-loader__flight-plane--alt" : ""}`}
          style={{ animationDelay: flight.delay }}
        >
          <span className="intro-loader__flight-wake" />
          <HeroPlaneIcon className="intro-loader__flight-plane-icon" />
        </div>
      ))}
    </div>
  );
}