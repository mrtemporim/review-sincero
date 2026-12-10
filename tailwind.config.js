module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0A0C10", surface: "#12151C", surface2: "#1A1E28", line: "#262B38",
        ink: "#E9ECF2", muted: "#8F98AB",
        brand: "#6C8CFF", danger: "#F5666F", success: "#34D399", warn: "#FBBF24",
      },
      fontFamily: { sans: ["var(--font-body)", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
