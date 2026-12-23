/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#FEF3EF",
          100: "#FDE4DB",
          200: "#FBC8B6",
          300: "#F8A487",
          400: "#F47850",
          500: "#EE5A36",
          600: "#D94E28",
          700: "#B63E1D",
          800: "#93341B",
          900: "#792E1A",
        },
      },
      fontFamily: {
        sans: [
          '"Inter"',
          '"Segoe UI Variable"',
          '"Segoe UI"',
          '"PingFang SC"',
          '"Microsoft YaHei UI"',
          '"Microsoft YaHei"',
          "system-ui",
          "sans-serif",
        ],
        mono: [
          '"JetBrains Mono"',
          '"Cascadia Code"',
          '"Consolas"',
          "monospace",
        ],
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(238, 90, 54, 0.25), 0 8px 32px -8px rgba(238, 90, 54, 0.45)",
        card: "0 1px 2px rgba(0,0,0,0.25), 0 8px 24px -12px rgba(0,0,0,0.35)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.22s ease-out both",
      },
    },
  },
  plugins: [],
};
