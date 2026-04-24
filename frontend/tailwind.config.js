/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        ink: {
          900: "#0b1220",
          800: "#111827",
          700: "#1f2937",
          500: "#6b7280",
          300: "#d1d5db",
        },
        brand: {
          50: "#eef6ff",
          100: "#d9eaff",
          500: "#2563eb",
          600: "#1d4ed8",
          700: "#1e40af",
        },
        duty: {
          off: "#94a3b8",
          sleeper: "#6366f1",
          driving: "#16a34a",
          onduty: "#f59e0b",
        },
      },
    },
  },
  plugins: [],
};
