/** Top-down jet silhouette — matches HeroGlobeVisual canvas plane (nose = +X). */
export function HeroPlaneIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="-11 -11 22 22"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <ellipse cx="0" cy="1" rx="6.2" ry="1.75" fill="rgba(15,23,42,0.14)" />
      <path
        fill="#0f172a"
        d="M7.9 0Q7.9-0.9 5-.95L1.3-1.1-.55-6.05-2.4-6.05-0.9-1.3-4.6-1.1-6.8-3.05-6.05-0.45h1.1L-6.8 3.05-4.6 1.1-0.9 1.3-2.4 6.05-.55 6.05 1.3 1.1 5 .95Q7.9.9 7.9 0Z"
      />
      <path
        stroke="#007bff"
        strokeWidth="1.1"
        strokeLinecap="round"
        d="M-2.2 0h6.2"
      />
    </svg>
  );
}