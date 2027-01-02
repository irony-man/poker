# Pokr Design System — POKR purple / mushroom

Warm purple brand on a mushroom page ground. Brass is a rare accent for money and
live state — not the primary CTA color.

There are two independent layers:

1. **App look** (`uiTheme`: `v1` Classic, `v2` Arcade, `v3` Glass) — lobby, profile, buttons, HUD chrome. Chosen on Profile → Theme. Default is Classic.
2. **Table felt** (`tableColorId` 0–8) — the oval only. Unchanged by app look.

## Semantic roles (prefer these)

Use the same Tailwind classes across Classic / Arcade / Glass. Themes only remassign CSS variables in [apps/web/app/theme.css](../apps/web/app/theme.css); components should not need `dark:` or theme-prefixed class variants.

| Role | CSS var | Tailwind | Used for |
| --- | --- | --- | --- |
| Page ground | `--bg-page` | `bg-page` | Shell / lobby / play page fill |
| Panel | `--bg-panel` | `bg-panel` | Primary panel fill (play ink or lobby paper via context) |
| Raised | `--bg-raised` | `bg-raised` | Nested cards / elevated surfaces |
| Overlay | `--bg-overlay` | `bg-overlay` | Modal scrims |
| Chrome | `--bg-chrome` | `bg-chrome` | Sidebar / purple chrome pigment |
| Text primary | `--text-primary` | `text-primary` | Body / titles (rebinding on panels) |
| Text muted | `--text-muted` | `text-muted` | Captions / secondary |
| On chrome | `--on-chrome` | `text-on-chrome` / `bg-on-chrome` | Glyphs and washes on purple chrome |
| Border | `--border-subtle` / `--border-strong` | `border-subtle` / `border-strong` | Default chrome borders (use opacity) |

Lobby (`.lobby-shell`) and play HUD (`.hud-panel`, chat docks) re-bind the semantic text/surface vars so `text-primary` stays correct on paper vs dusk vs dark ink.

**Do not** use `bg-mushroom` / `text-cream` / `text-ink-strong` for page or panel chrome — those brand names are migration aliases only.

Canonical tokens: [apps/web/app/theme.css](../apps/web/app/theme.css). Structural Arcade/Glass chrome (borders, blur, grid): [apps/web/app/globals.css](../apps/web/app/globals.css). Tailwind bridge: [apps/web/tailwind.config.ts](../apps/web/tailwind.config.ts). Android mirrors in [PokrTokens.kt](../apps/android/core/designsystem/src/main/java/com/pokr/android/core/designsystem/PokrTokens.kt).

## Redesign shell (2026)

Token values follow the redesign handoff (`ds_tokens`: rose / aubergine / gold / ink). The shell —
sidebar, mobile app bar, mobile tab bar and More sheet — looks the same in every app look; only
the page ground and surfaces change per look.

| Token | Classic | Arcade | Glass | Tailwind | Used for |
| --- | --- | --- | --- | --- | --- |
| `--bg-page` | `#E8DAD8` rose-200 | `#FFD23F` | `#2B0B4A` + radial wash (`--glass-wash-top` `#4F2283` → `--glass-wash-bottom` `#160428`) | `bg-page` | Page ground |
| `--bg-chrome` / `--sidebar` | `#1E0536` | `#1E0536` | `#1E0536` | `bg-chrome` | Sidebar + app bar |
| `--chrome-top` / `--chrome-bottom` | `#22063D` / `#170329` | same | same | — | Sidebar / app bar gradient |
| Lobby `--bg-panel` | `#FBF7F4` cream-50 | `#FFF59D` | frost (unchanged) | `bg-panel` | Cards |
| Lobby `--bg-raised` | `#F2E9E7` rose-100 | `#FFF59D` | frost (unchanged) | `bg-raised` | Nested cards |
| `--text-primary` | `#1E0536` ink-900 | `#1E0536` | white on dusk | `text-primary` | Body / titles |
| `--text-muted` | `#4E3D5A` ink-700 | `#3D2A45` | `#D6CCE8` | `text-muted` | Secondary copy |
| `--text-subtle` | `#6A5873` ink-600 | `#3D2A45` | `#D6CCE8` | `text-caption` | Captions, inactive tabs |
| `--line` / `--line-strong` | `#E2D3D0` / `#8F7D8A` | ink `#1E0536` | white (use with alpha) | `border-line`, `border-line-strong` | Opaque hairlines on paper |
| `--brand-soft` / `--brand-hover` | `#EFE6F6` / `#3D1766` | same | `#4C2E6C` / same (sheet keeps `#EFE6F6`) | `bg-brand-soft`, `text-brand-hover` | Active tab pill, icon tiles |
| `--brass` (accent) | `#E8C15A` gold-500 (light `#F3D98F`, dim `#8A6510`) | same | same | `bg-brass` | Money, the single accent CTA (`.btn-accent`), active nav marker |
| `--notify` | `#D93A3A` red-500 | same | same | `bg-notify` | Count + NEW badges (`.badge-notify`, `.badge-new`) |
| `--danger` / `--positive` | `#B8262B` / `#2FA36B` | same | same | `text-danger`, `bg-positive` | Errors, live/win |
| `--focus-ring` | `#7B4FD6` | ink | gold-300 | — | Focus outline |
| `--arcade-ink` | — | `#1E0536` | — | — | Arcade 3px outlines + hard offset shadows |
| `--shadow-soft/float/lift` | ds shadow sm / md / lg | hard 3 / 6 / 8px offsets | ds | `shadow-elev-sm/md/lg` | Paper elevation |
| `--radius-sm/md/lg/xl/2xl` | 8 / 12 / 16 / 20 / 28px | Arcade keeps its larger radii | Glass radii | `rounded-sm…xl` | Corners |
| `--font-display` | Outfit (next/font, `--font-outfit`) | Outfit | Outfit | `font-display` | Headings, buttons |
| `--shell-sidebar-w` | 248px | same | same | — | Desktop sidebar width |

Shell classes (globals.css): `.lobby-sidebar` / `.lobby-appbar` (purple chrome), `.nav-sidebar-item`
(+ `-active` with gold marker), `.sidebar-nav-kicker`, `.sidebar-card`, `.wallet-cell`, `.wallet-pill`,
`.lobby-tabbar` + `.tabbar-item`, `.lobby-sheet` + `.sheet-card` / `.sheet-row`, `.btn-accent`,
`.badge-notify`, `.badge-new`.

Sidebar groups lobby items into Play / Compete / Social / Improve (`groupedLobbyNav`), keeping the
`config/site-chrome.json` order and access inside each group. The mobile tab bar is Home, then the
shortcuts marked `players` in that file, then Profile (`mobileTabBar`); other visible items go to the
More sheet (`mobileOverflowNav`).

## Color (brand / domain)

| Token | Hex | Web (CSS var / Tailwind) | Android | Used for |
| --- | --- | --- | --- | --- |
| Page / bg-page | `#E6D9D7` | `--bg-page` / `bg-page` | `PokrColors.BgPage` | Page ground (Classic) |
| Text primary | `#1D0432` | `--text-primary` / `text-primary` | `PokrColors.TextPrimary` | Body on light / context-bound |
| Text muted | `#44304A` | `--text-muted` / `text-muted` | `PokrColors.TextMuted` | Secondary copy |
| Ink | `#0E0618` | `--ink` / `bg-ink` | `PokrColors.Ink` | Deep play chrome (legacy) |
| Ink panel / Sidebar | `#1D0432` | `--ink-panel` / `--sidebar` / `bg-chrome` | `PokrColors.InkPanel` / `.Sidebar` | Panels, rail, primary CTA end |
| Ink raised | `#2E1048` | `--ink-raised` / `bg-raised` | `PokrColors.InkRaised` | Raised play fills |
| Ink overlay | `#08030E` | `--ink-overlay` / `bg-overlay` | `PokrColors.InkOverlay` | Modal scrims |
| Mushroom (legacy) | `#E6D9D7` | `--mushroom` | `PokrColors.Mushroom` | Alias of page ground — prefer `bg-page` |
| On chrome | `#E6D9D7` | `--on-chrome` / `text-on-chrome` | `PokrColors.OnChrome` | Text/icons on purple chrome |
| Lobby panel | `#FFFCFA` | `--bg-panel` in lobby / `hud-panel` | `PokrColors.LobbyPanel` | Light cards |
| Lobby card | `#EDE4E2` | `--bg-raised` / `--lobby-card` | `PokrColors.LobbyCard` | Nested cards inside panels |
| Felt / Felt deep | `#1D0432` / `#120220` | `--felt` / `--felt-deep` | `PokrColors.FeltGreen*` | Table surface |
| Felt mid / edge | `#341252` / `#0A0414` | table felt mid/edge | `PokrColors.FeltMid` / `.FeltEdge` | Table radial + primary start |
| Felt rim / rim edge | `#120220` / `#A88CA2` | `--felt-rim*` | `PokrColors.FeltRim*` | Wood/brass rim |
| Brass | `#D6BA80` | `--brass` | `PokrColors.Brass` | Money / rare accent |
| Brass light / dim | `#ECDAB0` / `#765C30` | `--brass-light` / `--brass-dim` | `PokrColors.BrassLight` / `.BrassDim` | Accent hover / shadow |
| Cream (legacy) | `#F2EAE8` | `--cream` | `PokrColors.Cream` | Prefer `text-on-chrome` / context `text-primary` |
| Cream muted (legacy) | `#CEBECC` | `--cream-muted` | `PokrColors.CreamMuted` | Prefer `text-muted` |
| Danger | `#C0392B` | `--danger` | `PokrColors.Danger` | Fold / errors |
| Positive | `#48A87A` | `--positive` | `PokrColors.Positive` | Live / win |
| Patina | `#BAA2C6` | `--patina` | `PokrColors.Patina` | Informational |
| Card face / red / ink | `#FAF7F0` / `#E53935` / `#1A1A1A` | `--card-*` | `PokrColors.Card*` | Playing cards |

### Arcade (v2) / Glass (v3) remap

Selected on Profile → Theme. Does **not** change felt presets, playing cards, brass-as-money, `--danger`, or `--positive`. Themes remassign semantic vars in `theme.css`; components keep the same classes.

| Token | Classic | Arcade | Glass |
| --- | --- | --- | --- |
| `--bg-page` | `#E6D9D7` | `#FDE93D` (24px grid overlay) | dusk purple `#2A1848` |
| `--bg-chrome` / sidebar | `#1D0432` | `#5B21B6` | frost purple |
| Lobby `--bg-panel` | `#FFFCFA` | `#FFF59D` | frost fill |
| Lobby `--bg-raised` | `#EDE4E2` | `#FFF59D` | `#F4F0FA` |
| Page `--text-primary` | `#1D0432` | `#1A1028` | light on dusk; dark on frost panels |
| `--on-chrome` | `#E6D9D7` | `#FFFFFF` | `#FFFFFF` |
| Chrome | 1px muted borders, soft shadow | 3px black borders, hard `4px 4px 0 #000` shadow | ice rim + blur |
| Display font | RF Tone | Clash Display (web); system extra-bold (Android) |

Web applies `data-ui-theme="v2"|"v3"` on `<html>` (localStorage `pokr-ui-theme`, hydrated from `GET /api/me`). Android provides `PokrTheme(uiTheme)` from DataStore `ui_theme`.

### Chrome contexts

- **Lobby** (`.lobby-shell` / `FeltChrome.Lobby`): `bg-page` ground, paper `bg-panel`, `text-primary` dark ink, purple primary buttons.
- **Play** (table / offline HUD / `FeltChrome.Play`): purple `bg-panel`, `text-on-chrome` / light `text-primary` on docks, purple primary CTAs.

### Legacy aliases

`gold*` → `brass*`, `cyan*` → `patina*`, `felt-neon` / `Neon` → `positive`.
`mushroom` / `ink-strong` / `cream` → prefer `bg-page` / `text-primary` / `text-on-chrome`.

## Type

| Role | Web | Android | Used for |
| --- | --- | --- | --- |
| Display / heading | RF Tone (`--font-display`) | `FeltFonts.Display` | Headings, buttons, labels |
| Body | Inter (`font-body`) | `FeltFonts.Body` | Body copy, numerics |
| Serif | RF Tone stand-in | `FeltFonts.Serif` | Rare marquee only |

Android currently substitutes system sans/serif until families are bundled under `res/font`.

Numbers are money: use tabular figures (web `.tabular` / `tabular-nums`).

## Radius

`--radius-xs` 4px, `--radius-sm` 6px, `--radius-md` 10px, `--radius-lg` 14px,
`--radius-xl` 20px. Android mirrors them in `FeltRadius`.

## Elevation

| Token | Web | Used for |
| --- | --- | --- |
| Panel | `shadow-panel` | Floating panels and drawers |
| Raised | `shadow-raised` | Chips, small controls |
| Glow | `shadow-glow` | Soft mushroom focus only |
| Card | `shadow-card` | Playing cards |

## Motion

`--dur-fast` 120ms, `--dur-base` 180ms, `--dur-slow` 240ms, all on `--ease-out`
(`cubic-bezier(0.16, 1, 0.3, 1)`). `prefers-reduced-motion: reduce` collapses animation globally on web.

## Rules

- One brand purple in Classic. Primary CTAs use the `#341252` → `#1D0432` gradient with `text-on-chrome` label text. Arcade CTAs are solid purple, white label, thick black border.
- Brass means money or rare emphasis — not every heading. Arcade does not remap brass.
- Color carries one meaning: danger = fold/errors, positive = live/win, patina = info. These stay global across looks.
- Body and caption text floors at 11px (12px when it is body-adjacent). Glow belongs on live state, never on static chrome.
- Playing card backs use page-stock + sidebar hatch (not wood/brass). Cards do not follow Arcade.
- Prefer semantic utilities (`bg-page`, `text-primary`, `text-muted`, `border-subtle`, `text-on-chrome`) so the same classes work across Classic / Arcade / Glass.

### Buttons (redesign v2)

- `.btn-primary`: gold (`--brass`) fill, `--accent-ink` label, sentence case, 10px radius, `gap-2` for a leading icon. Glass uses the same gold. Arcade keeps a dark aubergine fill with a white label and ink outline, because gold on the sunflower ground fails contrast.
- `.btn-ghost` / `.btn-secondary`: outline (`--line-strong`) with a transparent fill and a leading icon. No uppercase or letter-spacing on any button primitive.
- Use `Button` `variant` (`gold`, `ghost`, `ink`, `choice` / `choiceSelected`, `choiceCard` / `choiceCardSelected` / `choiceCardCorrect` / `choiceCardWrong`, `stakeCard` / `stakeCardSelected`, `filter` / `filterSelected`, `chip` / `chipSelected`, `segment` / `segmentSelected`, `choiceOnChrome` / `choiceOnChromeSelected`, `ghostOnChrome`, `iconGhost`, `iconOnChrome`, `text` / `textBrass` / `textDanger` / `textOnChrome`, `menu` / `menuDanger`, `row` / `rowSelected`, `close`, `overlay`, `sheet` / `sheetDanger` / `sheetRow`, `underline` / `underlineSelected`) instead of restyling with `btn-*` classes or ad-hoc Tailwind. Keep `variant="unstyled"` for board tiles, felt seats, and CSS-module table chrome. Extra `className` is for layout only (`w-full`, `min-w-10`).
- Shell badges: NEW only on "Host a table". Friends shows the incoming friend-request count (hidden at 0). The mobile tab bar shows no other dots.
- Chips in Glass: `--brand-soft` is a dark wash so light chip text stays readable on dusk; `StatusChip` tones (via `data-tone`) and tinted `bg-<hue>/… text-<hue>` chips lift their ink to the bright tint of the same hue. Play-HUD chips keep their light fills. State hues (`--danger` / `--positive` / brass) are not remapped.
- Wallet: compact amounts (`formatCompactAmount`: 12.3K, 1.2M) with the full value in `title`.
