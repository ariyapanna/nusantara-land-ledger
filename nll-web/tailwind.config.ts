import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        nusantara: {
          950: "#071426",
          900: "#0B1F3A",
          800: "#122E54",
          700: "#1B4275",
          600: "#25589C",
        },
      },
    },
  },
  plugins: [],
};

export default config;
