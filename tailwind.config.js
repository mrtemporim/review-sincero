module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0D0E11",
        surface: "#14161A",
        surface2: "#1B1E24",
        line: "#272B33",
        ink: "#F2F4F7",
        muted: "#9AA2B1",
        brand: "#D4A853",
        danger: "#E56B6F",
        success: "#4EBF8B",
        warn: "#E0A44B",
      },
      fontFamily: { sans: ["var(--font-body)", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};