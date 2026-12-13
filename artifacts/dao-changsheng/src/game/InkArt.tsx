import type { SVGProps } from "react";
import type { CultivationPath } from "./types";

type ArtProps = SVGProps<SVGSVGElement> & { className?: string };

/** Original lightweight ink-wash character art. Motion is CSS-driven and pauses for reduced-motion users. */
export function InkCultivator({ className, path = "劍修", ...props }: ArtProps & { path?: CultivationPath }) {
  return (
    <svg className={className} viewBox="0 0 220 260" role="img" aria-label="水墨風修行者" {...props}>
      <defs>
        <linearGradient id="ink-robe" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#e8e3d4" />
          <stop offset=".55" stopColor="#aeb9a8" />
          <stop offset="1" stopColor="#526d60" />
        </linearGradient>
        <linearGradient id="ink-blade" x1="0" x2="1">
          <stop offset="0" stopColor="#d8c99d" />
          <stop offset=".5" stopColor="#fff8df" />
          <stop offset="1" stopColor="#8ca89a" />
        </linearGradient>
      </defs>
      <g className="ink-character-aura" fill="none" stroke="#b79a62" opacity=".58">
        <circle cx="108" cy="112" r="75" strokeDasharray="2 8" />
        <circle cx="108" cy="112" r="88" opacity=".45" />
      </g>
      <g className="ink-character-mist" fill="#e7e4d7" opacity=".75">
        <path d="M15 211c27-19 48 9 75-4s45-3 63 4 34-8 53-1c-25 20-48 10-69 18s-43-7-65 0-39-5-57-17Z" />
        <path d="M24 228c22-9 35 2 55-2s36 2 53 8 39-4 63 1c-27 12-44 3-65 10s-39-6-58-1-34-5-48-16Z" opacity=".55" />
      </g>
      <g className="ink-character-body">
        <path d="M87 90c-18 12-29 39-38 79l-18 46c22 12 49 15 78 12 34 3 61-3 81-15l-23-48c-7-39-20-65-39-76Z" fill="url(#ink-robe)" stroke="#52675b" strokeWidth="2.5" />
        <path d="M91 108 69 205l39 25 8-91 18 91 34-22-22-100-27-12Z" fill="#f0ecdf" opacity=".86" />
        <path d="M104 118 89 219m28-79 13 78m-57-33 28 10m41-18-28 12" fill="none" stroke="#60776a" strokeWidth="2" opacity=".7" />
        <path d="M76 131c-19 13-26 34-27 59 17 7 29 5 40-2l9-44m45-12c17 12 25 32 29 55-15 9-29 8-41 0l-8-44" fill="#c7d0c1" stroke="#52675b" strokeWidth="2" />
        <path d="M91 92c-3-17 5-31 19-34 17-3 27 8 27 26l-7 25-31 1Z" fill="#e5d8c3" stroke="#4b5c52" strokeWidth="2" />
        <path d="M84 75c-1-27 20-42 43-31 13 6 18 20 13 37-7-11-17-17-29-17-8 9-17 13-27 11Z" fill="#303f39" />
        <path d="M93 52c-13-14-11-28-1-36m12 29c-5-17 1-29 13-36m9 41c8-12 8-23 4-33" fill="none" stroke="#303f39" strokeWidth="5" strokeLinecap="round" />
        <path d="M104 82q6 4 12 0" fill="none" stroke="#8e6c59" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M99 111 116 126 133 111" fill="none" stroke="#a98955" strokeWidth="3" />
        {path === "劍修" && <>
          <path d="M153 111 184 29" stroke="#4e6258" strokeWidth="5" strokeLinecap="round" />
          <path d="m184 29 8-19 2 22-10 13-6-5Z" fill="url(#ink-blade)" stroke="#64796c" strokeWidth="1.5" />
          <path d="M143 129 158 139" stroke="#9a8153" strokeWidth="5" strokeLinecap="round" />
        </>}
        {path === "法修" && <g className="ink-path-spell" fill="none" stroke="#8daeb0" strokeWidth="2">
          <circle cx="176" cy="76" r="15" strokeDasharray="2 4" />
          <circle cx="176" cy="76" r="7" fill="#d5e4d9" fillOpacity=".75" />
          <path d="M176 55v-8m0 58v-8m-21-21h-8m58 0h-8" />
          <path d="m160 60 32 32m0-32-32 32" opacity=".45" />
        </g>}
        {path === "體修" && <g className="ink-path-body" fill="none" stroke="#9a7957" strokeWidth="4" strokeLinecap="round">
          <path d="m48 151 22 8m81-8-20 9" />
          <path d="m45 164 22 7m84-7-20 8" strokeWidth="2" />
          <path d="M69 205q39 17 78-1" strokeWidth="3" opacity=".7" />
        </g>}
      </g>
      <g className="ink-character-particles" fill="#b99b60">
        <circle cx="43" cy="94" r="2.5" /><circle cx="169" cy="76" r="2" /><circle cx="34" cy="163" r="1.7" /><circle cx="188" cy="174" r="2.2" />
      </g>
    </svg>
  );
}

export function InkBeast({ className, ...props }: ArtProps) {
  return (
    <svg className={className} viewBox="0 0 120 100" role="img" aria-label="水墨妖獸" {...props}>
      <g className="ink-beast-aura" fill="none" stroke="#a98a58" opacity=".55">
        <circle cx="60" cy="51" r="42" strokeDasharray="2 6" />
      </g>
      <g className="ink-beast-body" fill="#667b6c" stroke="#34483e" strokeWidth="2.5" strokeLinejoin="round">
        <path d="M20 65 10 40l20 10 12-24 12 17 18-14 7 23 25-8-11 25-22 12-31-2Z" />
        <path d="m34 42-5-23 18 13m26 1 14-21-1 29" fill="#849486" />
        <path d="M46 62q14 9 29-1" fill="none" stroke="#e8dfc9" strokeWidth="3" />
        <path d="M41 52h4m29-2h4" stroke="#f1e6c9" strokeWidth="4" strokeLinecap="round" />
        <path d="m28 73-7 13m61-11 8 11" fill="none" strokeWidth="5" strokeLinecap="round" />
      </g>
      <g className="ink-beast-ink" fill="#34483e" opacity=".32">
        <path d="M12 31c12-13 19-11 29-8-13 2-17 9-29 8Zm75-8c11-8 17-5 25 0-12-2-17 2-25 0Z" />
      </g>
    </svg>
  );
}
