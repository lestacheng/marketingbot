import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "SF Pro Text",
          "SF Pro Display",
          "Inter",
          "Segoe UI",
          "sans-serif",
        ],
      },
      colors: {
        ink: "#1d1d1f",
        mute: "#6e6e73",
        ios: "#007aff",
        canvas: "#ececf1",
      },
      boxShadow: {
        card: "0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.06)",
        float: "0 16px 50px rgba(0,0,0,0.16)",
      },
      borderRadius: {
        card: "22px",
        sheet: "28px",
      },
    },
  },
  plugins: [],
};

export default config;
