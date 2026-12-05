/**
 * Morpheus landing. Wordmark + tagline + one split pill into the app.
 * Design: docs/morpheus/ (landing board). Nothing else on this page by design.
 */
import Link from "next/link";

export default function Landing() {
  return (
    <div className="morpheus m-landing">
      <svg className="m-landing__rings" aria-hidden="true" viewBox="0 0 1440 900" preserveAspectRatio="none">
        <g fill="none" stroke="#ffffff" strokeOpacity=".08">
          <ellipse cx="720" cy="450" rx="260" ry="260" />
          <ellipse cx="720" cy="450" rx="420" ry="420" />
          <ellipse cx="720" cy="450" rx="600" ry="600" />
        </g>
      </svg>
      <div className="m-landing__inner">
        <span className="m-landing__eyebrow">Robot hardware diagnosis</span>
        <h1 className="m-wordmark">MORPHEUS</h1>
        <p className="m-tagline">Synchronise with Reality</p>
        {/* "Your robots" lives at /devices until the robots list is restyled. */}
        <Link className="m-split-pill" href="/devices" aria-label="Enter the Real World">
          <span className="m-split-pill__blue">Enter the</span>
          <span className="m-split-pill__red">Real World</span>
        </Link>
      </div>
    </div>
  );
}
