// ── Design tokens ─────────────────────────────────────────────
// One rule: colour means grammar. Blue, pink and green are der, die and das,
// and the case colours are the cases; nothing else in the interface may use
// them. Everything you can press or that shows progress is gold, right is
// teal, wrong is red, and the rest is slate.
//
// styles.css reads the same values as custom properties (App sets them from
// here). The Spickzettel (scripts/cheatsheet/template.html) is a static page
// in an iframe and cannot import this file, so its :root block copies them.

export const COLORS = {
  // surfaces
  bg: "#12151c",
  surface: "#1a1f29",
  surfaceAlt: "#212734",
  surfaceDeep: "#0e1117",
  border: "#2b3241",
  borderSoft: "#353e50",

  // text
  txt: "#dfe4ec",
  txtStrong: "#f5f7fa",
  mute: "#9ba5b7",
  faint: "#7c879b",
  ghost: "#7c879b",

  // actions and progress
  accent: "#f5c451",
  accentText: "#f5c451",
  onAccent: "#1d1605",

  // feedback
  success: "#2fb8a0",
  successText: "#5fdcc5",
  successBg: "#12332f",
  danger: "#e5605f",
  dangerText: "#ff9f9b",
  dangerBg: "#3a1d22",
  warn: "#f5c451",
  streak: "#f5c451",

  // noun genders (der / die / das / plural)
  der: "#3b82f6",
  die: "#ec4899",
  das: "#22c55e",
  plural: "#a3acbb",
  derText: "#6eabff",
  dieText: "#f783bd",
  dasText: "#5bdc86",

  // grammatical cases: text colour and tinted background
  nom: "#a3acbb", nomBg: "#a3acbb1f",
  akk: "#f0926b", akkBg: "#3b2319",
  dat: "#6ecbd6", datBg: "#173238",
  gen: "#b4a2ee", genBg: "#2a2445",
};

export const TXT = COLORS.txt;
export const MUTE = COLORS.mute;
export const FAINT = COLORS.faint;

export const FONT =
  "ui-sans-serif, -apple-system, 'Segoe UI', Roboto, system-ui, sans-serif";
// German words. A semi-condensed face in the spirit of DIN road signs: long
// compounds (Geschwindigkeitsbeschränkung) stay on one line on a phone.
export const FONT_DE = `'Barlow Semi Condensed', ${FONT}`;
