import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef9ff",
          100: "#d9f0ff",
          500: "#2c8cff",
          600: "#1f6fe0",
          700: "#1957b8",
          900: "#0c2a5c"
        }
      }
    }
  },
  plugins: []
};

export default config;
