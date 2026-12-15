import type { Config } from "tailwindcss";

// Every colour is a CSS variable (see globals.css) so the whole app switches between the dark and light themes.
const c = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: c("brand"), 50: c("brand-50"), 100: c("brand-100"), 200: c("brand-200"), 600: c("brand-600"), 700: c("brand-700") },
        "on-brand": c("on-brand"),
        ink: { DEFAULT: c("ink"), 2: c("ink-2") },
        navy: { DEFAULT: c("navy"), 700: c("ink-2"), 500: c("slate-600") },
        canvas: c("canvas"),
        surface: { DEFAULT: c("surface"), 2: c("surface-2") },
        slate: { 50: c("slate-50"), 100: c("slate-100"), 200: c("slate-200"), 300: c("slate-300"), 400: c("slate-400"), 500: c("slate-500"), 600: c("slate-600"), 700: c("slate-700"), 800: c("slate-800"), 900: c("slate-900") },
        success: { DEFAULT: c("success"), 50: c("success-50"), ink: c("success-ink") },
        warning: { DEFAULT: c("warning"), 50: c("warning-50"), ink: c("warning-ink") },
        danger: { DEFAULT: c("danger"), 50: c("danger-50"), ink: c("danger-ink") },
      },
      fontFamily: { sans: ["var(--font-heebo)", "Heebo", "Assistant", "system-ui", "sans-serif"] },
      boxShadow: { card: "var(--shadow-card)", glow: "0 0 0 1px rgb(var(--brand) / .35), 0 8px 30px -6px rgb(var(--brand) / .45)" },
      keyframes: { rise: { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "none" } }, float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-6px)" } } },
      animation: { rise: "rise .4s ease-out both", float: "float 6s ease-in-out infinite" },
    },
  },
  plugins: [],
};
export default config;
