/** @type {import('tailwindcss').Config} */
// Cartographer design system — warm drafting-table. Colors ARE the data:
// ember = traditional/distress, sage = creative, brass reserved strictly for
// live Deal Architect math. Tokens are exposed both as Tailwind theme colors
// and as CSS variables (see index.css) so SVG fills can read them too.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F4EFE6",
        surface: "#FBF8F1",
        surfaceRaised: "#FFFFFF",
        ink: "#211C16",
        muted: "#8A8275",
        hairline: "#E4DCCC",
        ember: "#C45B28",
        sage: "#5C7A53",
        brass: "#C79A3A",
        danger: "#A8341F",
        // washes
        goldenWash: "#EAF0E2",
        distressWash: "#F6E7DC",
      },
      fontFamily: {
        display: ['"Fraunces"', "Georgia", "serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "monospace"],
        sans: ['"Inter"', "system-ui", "sans-serif"],
      },
      borderRadius: {
        card: "10px",
        chip: "8px",
      },
      boxShadow: {
        // restrained — drafting table uses hairline rules, not heavy elevation
        stamp: "0 1px 0 0 rgba(33,28,22,0.04), 0 1px 2px 0 rgba(33,28,22,0.05)",
        drawer: "-8px 0 32px -12px rgba(33,28,22,0.18)",
      },
      transitionTimingFunction: {
        carto: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};
