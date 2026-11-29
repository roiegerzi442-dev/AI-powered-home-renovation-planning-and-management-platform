import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: "#7047EB", 50: "#F3EFFE", 100: "#E6DEFC", 200: "#CDBDF9", 600: "#5F37D6", 700: "#4F2BB8" },
        navy: { DEFAULT: "#151C32", 700: "#26304D", 500: "#4A5576" },
        canvas: "#F7F8FC",
        success: { DEFAULT: "#16A34A", 50: "#E8F7EE" },
        warning: { DEFAULT: "#EA8A0C", 50: "#FFF3E0" },
        danger: { DEFAULT: "#DC2626", 50: "#FDECEC" },
      },
      fontFamily: { sans: ["var(--font-heebo)", "Heebo", "Assistant", "system-ui", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgba(21,28,50,.04), 0 4px 16px rgba(21,28,50,.05)" },
      keyframes: { rise: { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "none" } } },
      animation: { rise: "rise .4s ease-out both" },
    },
  },
  plugins: [],
};
export default config;
