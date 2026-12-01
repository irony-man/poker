/* Card art + icon SVGs from the Games landing handoff (games-desktop-signed-in.html). */
import type { ReactNode } from 'react';

export const SVG_ART: Record<string, { background: string; svg: ReactNode }> = {
  'ludo': {
    background: 'radial-gradient(circle at 20% 20%,#3d1766 0%,#1e0536 72%,#13021f 100%)',
    svg: (
<svg aria-hidden="true" focusable="false" viewBox="0 0 480 170" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
    <g transform="translate(38,14) rotate(-6 90 70)">
      <rect x="0" y="0" width="144" height="144" rx="16" fill="#fbf7f4" stroke="#1e0536" strokeWidth="3"/>
      <rect x="8" y="8" width="52" height="52" rx="10" fill="#d93a3a"/>
      <rect x="84" y="8" width="52" height="52" rx="10" fill="#2fa36b"/>
      <rect x="8" y="84" width="52" height="52" rx="10" fill="#2f4594"/>
      <rect x="84" y="84" width="52" height="52" rx="10" fill="#e8c15a"/>
      <rect x="16" y="16" width="36" height="36" rx="7" fill="#fff" opacity=".92"/>
      <rect x="92" y="16" width="36" height="36" rx="7" fill="#fff" opacity=".92"/>
      <rect x="16" y="92" width="36" height="36" rx="7" fill="#fff" opacity=".92"/>
      <rect x="92" y="92" width="36" height="36" rx="7" fill="#fff" opacity=".92"/>
      <circle cx="26" cy="26" r="5.5" fill="#d93a3a"/><circle cx="42" cy="26" r="5.5" fill="#d93a3a"/>
      <circle cx="26" cy="42" r="5.5" fill="#d93a3a"/><circle cx="42" cy="42" r="5.5" fill="#d93a3a"/>
      <circle cx="102" cy="26" r="5.5" fill="#2fa36b"/><circle cx="118" cy="26" r="5.5" fill="#2fa36b"/>
      <circle cx="102" cy="42" r="5.5" fill="#2fa36b"/><circle cx="118" cy="42" r="5.5" fill="#2fa36b"/>
      <circle cx="26" cy="102" r="5.5" fill="#2f4594"/><circle cx="42" cy="102" r="5.5" fill="#2f4594"/>
      <circle cx="102" cy="102" r="5.5" fill="#c99a2e"/><circle cx="118" cy="118" r="5.5" fill="#c99a2e"/>
      <rect x="60" y="60" width="24" height="24" rx="4" fill="#1e0536"/>
      <polygon points="60,60 84,60 72,72" fill="#2fa36b"/>
      <polygon points="84,60 84,84 72,72" fill="#e8c15a"/>
      <polygon points="84,84 60,84 72,72" fill="#2f4594"/>
      <polygon points="60,84 60,60 72,72" fill="#d93a3a"/>
      <rect x="64" y="10" width="16" height="12" rx="2" fill="#efe6f6"/><rect x="64" y="25" width="16" height="12" rx="2" fill="#2fa36b" opacity=".85"/>
      <rect x="64" y="40" width="16" height="12" rx="2" fill="#2fa36b" opacity=".85"/>
      <rect x="64" y="92" width="16" height="12" rx="2" fill="#2f4594" opacity=".85"/><rect x="64" y="107" width="16" height="12" rx="2" fill="#2f4594" opacity=".85"/>
      <rect x="64" y="122" width="16" height="12" rx="2" fill="#efe6f6"/>
    </g>
    <g transform="translate(245,42)">
      <circle cx="24" cy="68" r="20" fill="#e8c15a" stroke="#1e0536" strokeWidth="3"/>
      <circle cx="24" cy="64" r="9" fill="#fff" opacity=".45"/>
      <circle cx="72" cy="52" r="20" fill="#2bb3a3" stroke="#1e0536" strokeWidth="3"/>
      <circle cx="72" cy="48" r="9" fill="#fff" opacity=".45"/>
    </g>
    <g transform="translate(362,38) rotate(12 36 36)">
      <rect x="0" y="0" width="76" height="76" rx="16" fill="#ffffff" stroke="#e8c15a" strokeWidth="3"/>
      <circle cx="22" cy="20" r="6" fill="#1e0536"/><circle cx="54" cy="20" r="6" fill="#1e0536"/>
      <circle cx="22" cy="38" r="6" fill="#1e0536"/><circle cx="54" cy="38" r="6" fill="#1e0536"/>
      <circle cx="22" cy="56" r="6" fill="#1e0536"/><circle cx="54" cy="56" r="6" fill="#1e0536"/>
    </g>
  </svg>
    ),
  },
  'snakes-ladders': {
    background: 'radial-gradient(circle at 80% 25%,#1d2a5c 0%,#131c42 58%,#0f1736 100%)',
    svg: (
<svg aria-hidden="true" focusable="false" viewBox="0 0 480 170" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
    <g transform="translate(28,16)">
      <rect x="0" y="0" width="424" height="138" rx="14" fill="#fbf7f4" stroke="#1e0536" strokeWidth="2.5"/>
      <rect x="10" y="10" width="78" height="36" rx="6" fill="#f2e9e7"/>
      <rect x="92" y="10" width="78" height="36" rx="6" fill="#efe6f6"/>
      <rect x="174" y="10" width="78" height="36" rx="6" fill="#f2e9e7"/>
      <rect x="256" y="10" width="78" height="36" rx="6" fill="#efe6f6"/>
      <rect x="338" y="10" width="76" height="36" rx="6" fill="#e8c15a"/>
      <text x="376" y="34" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="800" fontSize="16" fill="#1e0536">100</text>
      <text x="295" y="34" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#4e3d5a">99</text>
      <text x="213" y="34" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#4e3d5a">98</text>
      <text x="131" y="34" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#4e3d5a">97</text>
      <text x="49" y="34" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#4e3d5a">96</text>

      <rect x="10" y="51" width="78" height="36" rx="6" fill="#efe6f6"/>
      <rect x="92" y="51" width="78" height="36" rx="6" fill="#f2e9e7"/>
      <rect x="174" y="51" width="78" height="36" rx="6" fill="#e3f5f2"/>
      <rect x="256" y="51" width="78" height="36" rx="6" fill="#f2e9e7"/>
      <rect x="338" y="51" width="76" height="36" rx="6" fill="#efe6f6"/>
      <text x="49" y="75" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#4e3d5a">85</text>
      <text x="131" y="75" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#4e3d5a">84</text>
      <text x="213" y="75" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#136b63">83</text>
      <text x="295" y="75" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#4e3d5a">82</text>
      <text x="376" y="75" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#4e3d5a">81</text>

      <rect x="10" y="92" width="78" height="36" rx="6" fill="#f2e9e7"/>
      <rect x="92" y="92" width="78" height="36" rx="6" fill="#fdf4d9"/>
      <rect x="174" y="92" width="78" height="36" rx="6" fill="#f2e9e7"/>
      <rect x="256" y="92" width="78" height="36" rx="6" fill="#efe6f6"/>
      <rect x="338" y="92" width="76" height="36" rx="6" fill="#f2e9e7"/>
      <text x="49" y="116" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#4e3d5a">76</text>
      <text x="131" y="116" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#8a6510">77</text>
      <text x="213" y="116" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#4e3d5a">78</text>
      <text x="295" y="116" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#4e3d5a">79</text>
      <text x="376" y="116" textAnchor="middle" fontFamily="Outfit,sans-serif" fontWeight="700" fontSize="14" fill="#4e3d5a">80</text>

      <g stroke="#b8902f" strokeWidth="5" strokeLinecap="round">
        <line x1="118" y1="114" x2="188" y2="24"/>
        <line x1="142" y1="120" x2="212" y2="30"/>
        <line x1="125" y1="104" x2="148" y2="110" stroke="#e8c15a" strokeWidth="4"/>
        <line x1="142" y1="82" x2="165" y2="88" stroke="#e8c15a" strokeWidth="4"/>
        <line x1="159" y1="60" x2="182" y2="66" stroke="#e8c15a" strokeWidth="4"/>
        <line x1="176" y1="38" x2="199" y2="44" stroke="#e8c15a" strokeWidth="4"/>
      </g>

      <path d="M296 26 C348 22, 260 66, 326 76 C378 84, 344 114, 388 112" fill="none" stroke="#136b63" strokeWidth="15" strokeLinecap="round"/>
      <path d="M296 26 C348 22, 260 66, 326 76 C378 84, 344 114, 388 112" fill="none" stroke="#2bb3a3" strokeWidth="9" strokeLinecap="round"/>
      <circle cx="294" cy="26" r="10" fill="#2bb3a3" stroke="#136b63" strokeWidth="2.5"/>
      <circle cx="291" cy="23" r="2.2" fill="#fff"/><circle cx="291" cy="29" r="2.2" fill="#fff"/>
      <circle cx="48" cy="28" r="11" fill="#d93a3a" stroke="#1e0536" strokeWidth="2.5"/>
      <circle cx="46" cy="25" r="3.5" fill="#fff" opacity=".6"/>
    </g>
  </svg>
    ),
  },
};

export const GAME_ICON: Record<string, ReactNode> = {
  'ludo': (
<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="3"/><circle cx="8.5" cy="8.5" r="1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/></svg>
  ),
  'snakes-ladders': (
<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3v18"/><path d="M16 3v18"/><path d="M8 7h8"/><path d="M8 12h8"/><path d="M8 17h8"/></svg>
  ),
  'memory-match': (
<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>
  ),
  'court-piece': (
<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2.5" y="6" width="10" height="14" rx="2" transform="rotate(-12 7.5 13)"/><rect x="10" y="4" width="10" height="14" rx="2" transform="rotate(8 15 11)"/><path d="M15.4 8.6l1.3 2.2-1.3 2.2-1.3-2.2z"/></svg>
  ),
  'gadha-ladan': (
<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l2.2 4.6L19 8.2l-3.5 3.4.8 4.9L12 14.8 7.7 16.5l.8-4.9L5 8.2l4.8-.6L12 3z"/></svg>
  ),
  'teen-patti': (
<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="10" height="14" rx="1.5"/><rect x="7" y="5" width="10" height="14" rx="1.5"/><rect x="11" y="5" width="10" height="14" rx="1.5"/></svg>
  ),
};
