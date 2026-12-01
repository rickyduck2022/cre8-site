export const themeColors = {
  neutral: {
    50: "#F2F3F5",
    400: "#9299A5",
    700: "#3A414E",
    800: "#303746",
    900: "#222630",
    950: "#171A20",
  },
  orange: {
    400: "#FF922B",
    500: "#F57C00",
    600: "#D46B00",
  },
  cyan: {
    400: "#35C5D8",
  },
  green: {
    400: "#4DD89A",
  },
  violet: { 400: "#B49AFF" },
  gold: { 400: "#FFDC73", 500: "#F2C94C", 600: "#CFA82D" },
  blue: {
    400: "#82B1FF",
    500: "#4285F4",
  },
} as const;

export type ThemeColors = typeof themeColors;

export const semanticTokens = {
  inset: {
    compact: "var(--spacing-3)",
    standard: "var(--spacing-4)",
    "toolbar-block": "var(--spacing-3)",
    "toolbar-inline": "var(--spacing-4)",
    "page-inline": "clamp(var(--spacing-4), 3vw, var(--spacing-8))",
  },
  tutorial: {
    "outline-gradient": "linear-gradient(120deg, var(--action-primary), var(--audio-dub-active), var(--audio-stems-presets-active), var(--audio-vocal-active), var(--action-primary))",
    "panel-outline-gradient": "linear-gradient(120deg, color-mix(in srgb, var(--action-primary) 40%, var(--surface-raised)), color-mix(in srgb, var(--audio-dub-active) 40%, var(--surface-raised)), color-mix(in srgb, var(--audio-stems-presets-active) 40%, var(--surface-raised)), color-mix(in srgb, var(--audio-vocal-active) 40%, var(--surface-raised)), color-mix(in srgb, var(--action-primary) 40%, var(--surface-raised)))",
  },
  brand: { "mark-filter": "none" },
  surface: {
    canvas: "var(--color-neutral-950)",
    raised: "var(--color-neutral-900)",
    control: "var(--color-neutral-800)",
    frosted: "color-mix(in srgb, var(--surface-raised) 88%, transparent)",
  },
  overlay: { modal: "rgb(5 8 12 / 78%)", blur: "0.25rem" },
  unread: {
    surface: "color-mix(in srgb, var(--color-blue-500) 35%, var(--surface-raised))",
    "surface-hover": "color-mix(in srgb, var(--color-blue-500) 45%, var(--surface-raised))",
    border: "var(--color-blue-400)",
  },
  border: {
    default: "var(--color-neutral-700)",
  },
  vault: {
    label: "var(--text-secondary)",
    "rail-surface": "var(--surface-canvas)",
    "rail-edge": "var(--border-default)",
    hardware: "var(--color-neutral-700)",
    "panel-highlight": "color-mix(in srgb, var(--color-neutral-50) 7%, transparent)",
    "panel-shadow": "inset 0 1px var(--vault-panel-highlight), inset 0 -1px var(--vault-rail-surface), var(--shadow-card)",
  },
  window: {
    border: "var(--border-default)",
    header: "var(--surface-canvas)",
    "header-active": "var(--surface-control)",
    indicator: "var(--color-cyan-400)",
    focus: "color-mix(in srgb, var(--color-blue-500) 65%, var(--surface-canvas))",
    shadow: "0 0.75rem 1.5rem rgb(0 0 0 / 55%), 0 1.5rem 3.5rem rgb(0 0 0 / 60%)",
    "shadow-active": "0 1rem 2rem rgb(0 0 0 / 65%), 0 2rem 5rem rgb(0 0 0 / 75%)",
    "tab-surface": "var(--surface-canvas)",
    "tab-selected": "var(--surface-raised)",
    "tab-hover": "var(--surface-control)",
    "tab-border": "var(--border-default)",
    "tab-indicator": "var(--focus-ring)",
    "dialog-tab-border": "var(--text-primary)",
    "highlight-surface": "var(--surface-control)",
    "highlight-border": "var(--action-primary)",
    "addition-accent": "var(--action-primary)",
    "addition-mixed-accent": "initial",
    "addition-shadow": "0 0 0.875rem var(--window-addition-accent)",
    "dock-surface": "color-mix(in srgb, var(--surface-canvas) 88%, transparent)",
    "preview-opacity": "0.5",
    "manager-current-accent": "var(--text-primary)",
    "manager-explorer-accent": "color-mix(in srgb, var(--text-primary) 55%, var(--text-secondary))",
    "manager-canvas": "var(--color-neutral-800)",
    "manager-surface": "var(--color-neutral-700)",
    "manager-control": "color-mix(in srgb, var(--color-neutral-700) 90%, var(--color-neutral-50))",
    "manager-border": "color-mix(in srgb, var(--color-neutral-700) 65%, var(--color-neutral-50))",
    "manager-text": "var(--color-neutral-50)",
    "manager-selection-surface": "var(--color-neutral-950)",
    "manager-selection-hover": "var(--color-neutral-900)",
    "manager-selection-text": "var(--color-neutral-50)",
    "manager-media-text": "var(--color-neutral-50)",
    "restore-accent": "var(--color-neutral-700)",
    "restore-surface": "var(--window-manager-canvas)",
    "restore-open-surface": "color-mix(in srgb, var(--window-restore-accent) 35%, var(--color-neutral-950))",
    "restore-focused-surface": "color-mix(in srgb, var(--window-restore-accent) 18%, var(--color-neutral-950))",
    "restore-hover-surface": "color-mix(in srgb, var(--window-restore-accent) 28%, var(--color-neutral-950))",
    "restore-text": "var(--color-neutral-50)",
    "manager-stems-presets-muted": "color-mix(in srgb, var(--audio-stems-presets-active) 22%, var(--window-manager-canvas))",
    "manager-vocal-muted": "color-mix(in srgb, var(--audio-vocal-active) 22%, var(--window-manager-canvas))",
    "manager-vocal-open": "color-mix(in srgb, var(--audio-vocal-active) 30%, var(--window-manager-canvas))",
    "manager-dub-muted": "color-mix(in srgb, var(--audio-dub-active) 22%, var(--window-manager-canvas))",
    "manager-stems-presets-open": "color-mix(in srgb, var(--audio-stems-presets-active) 30%, var(--window-manager-canvas))",
    "manager-dub-open": "color-mix(in srgb, var(--audio-dub-active) 30%, var(--window-manager-canvas))",
    "manager-other-muted": "var(--color-neutral-900)",
    "manager-muted": "color-mix(in srgb, var(--color-neutral-50) 80%, var(--color-neutral-400))",
  },
  text: {
    primary: "var(--color-neutral-50)",
    secondary: "var(--color-neutral-400)",
    "on-accent": "var(--color-neutral-950)",
  },
  action: {
    dub: "var(--audio-dub-active)",
    vocal: "var(--audio-vocal-active)",
    "stems-presets": "var(--audio-stems-presets-active)",
    primary: "var(--color-orange-500)",
    "primary-hover": "var(--color-orange-400)",
    "primary-pressed": "var(--color-orange-600)",
  },
  audio: {
    active: "var(--color-cyan-400)",
    highlight: "var(--color-neutral-50)",
    "dub-active": "var(--color-cyan-400)",
    "stems-presets-active": "var(--color-green-400)",
    "vocal-active": "var(--color-violet-400)",
    inactive: "var(--color-neutral-700)",
    "volume-idle": "color-mix(in srgb, var(--media-accent, var(--audio-active)) 45%, var(--text-secondary))",
  },
  focus: {
    ring: "var(--color-cyan-400)",
  },
  link: {
    default: "var(--color-blue-500)",
  },
  audience: {
    worldwide: "var(--color-blue-500)",
    private: "var(--color-cyan-400)",
    alist: "var(--color-gold-500)",
  },
  navigation: {
    "vaults-accent": "var(--color-blue-400)",
  },
  release: {
    "alist-surface": "var(--color-neutral-950)",
    "alist-text": "var(--color-neutral-50)",
    "alist-text-secondary": "var(--color-neutral-400)",
    "alist-accent": "var(--audience-alist)",
    "alist-accent-hover": "var(--color-gold-400)",
    "alist-accent-pressed": "var(--color-gold-600)",
    "alist-waveform-inactive": "color-mix(in srgb, var(--release-alist-surface) 70%, var(--release-alist-accent))",
    "alist-media-surface": "color-mix(in srgb, var(--release-alist-accent) 10%, var(--release-alist-surface))",
    "alist-error": "var(--color-orange-400)",
  },
  status: {
    error: "var(--color-danger)",
  },
} as const;

export type SemanticTokens = typeof semanticTokens;

export const lightThemeTokens = {
  brand: { "mark-filter": "invert(1)" },
  surface: {
    canvas: "var(--surface-inverse)",
    raised: "var(--surface-inverse-raised)",
    control: "var(--surface-inverse-control)",
    "media-section": "color-mix(in srgb, var(--color-blue-500) 8%, var(--surface-inverse))",
  },
  border: { default: "var(--border-inverse)" },
  text: { primary: "var(--text-inverse)", secondary: "var(--text-inverse-secondary)" },
  focus: { ring: "var(--audio-inverse-active)" },
  link: { default: "color-mix(in srgb, var(--color-blue-500) 65%, var(--text-inverse))" },
  status: { error: "var(--status-inverse-error)" },
  window: {
    shadow: "0 0.75rem 1.5rem rgb(0 0 0 / 12%), 0 1.5rem 3.5rem rgb(0 0 0 / 10%)",
    "shadow-active": "0 1rem 2rem rgb(0 0 0 / 18%), 0 2rem 5rem rgb(0 0 0 / 15%)",
  },
  shadow: {
    card: "0 0.125rem 0.375rem rgb(0 0 0 / 8%), 0 0.5rem 1rem rgb(0 0 0 / 6%)",
    floating: "0 0.25rem 0.5rem rgb(0 0 0 / 12%), 0 0.75rem 2rem rgb(0 0 0 / 15%)",
    input: "inset 0 1px 3px rgb(0 0 0 / 10%)",
    "media-inset": "inset 0 1px 3px rgb(0 0 0 / 8%)",
    control: "0 1px 3px rgb(0 0 0 / 12%)",
  },
  color: {
    background: "var(--surface-inverse)",
    surface: "var(--surface-inverse-raised)",
    text: "var(--text-inverse)",
    muted: "var(--text-inverse-secondary)",
    border: "var(--border-inverse)",
  },
} as const;

export const layers = {
  "snap-preview": 99,
  "mini-player": 100,
  windows: 110,
  popover: 120,
  modal: 200,
  notification: 1000,
} as const;

export const typography = {
  font: {
    interface: "var(--font-interface)",
    mono: "var(--font-mono)",
  },
  size: {
    micro: "var(--type-size-micro)",
    caption: "var(--type-size-caption)",
    label: "var(--type-size-label)",
    compact: "var(--type-size-compact)",
    body: "var(--type-size-body)",
    input: "var(--type-size-input)",
    section: "var(--type-size-section)",
    heading: "var(--type-size-heading)",
    title: "var(--type-size-title)",
    page: "var(--type-size-page)",
    buttonSmall: "var(--type-size-button-small)",
    buttonMedium: "var(--type-size-button-medium)",
    buttonLarge: "var(--type-size-button-large)",
  },
  leading: {
    tight: "var(--type-leading-tight)",
    control: "var(--type-leading-control)",
    body: "var(--type-leading-body)",
  },
  weight: {
    regular: "var(--type-weight-regular)",
    medium: "var(--type-weight-medium)",
    strong: "var(--type-weight-strong)",
  },
  tracking: {
    heading: "var(--type-tracking-heading)",
    eyebrow: "var(--type-tracking-eyebrow)",
  },
} as const;
export type Typography = typeof typography;

export const spacing = [4, 8, 12, 16, 24, 32, 48, 64] as const;
export type Spacing = (typeof spacing)[number];

export const radius = [0, 1, 2, 4, 6, 10] as const;
export type Radius = (typeof radius)[number];
