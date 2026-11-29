import { createTheme, rem } from "@mantine/core";

/** Cool slate + lagoon accent — not purple, not cream/terracotta. */
export const theme = createTheme({
  primaryColor: "lagoon",
  fontFamily:
    '"Source Sans 3", "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif',
  fontFamilyMonospace:
    '"IBM Plex Mono", ui-monospace, "Cascadia Code", Menlo, monospace',
  headings: {
    fontFamily: '"Fraunces", "Iowan Old Style", Georgia, serif',
    fontWeight: "600",
    sizes: {
      h1: { fontSize: rem(40), lineHeight: "1.15" },
      h2: { fontSize: rem(24), lineHeight: "1.25" },
      h3: { fontSize: rem(18), lineHeight: "1.35" },
    },
  },
  defaultRadius: "md",
  colors: {
    lagoon: [
      "#e6f7f4",
      "#c5ebe4",
      "#9ed9ce",
      "#72c5b5",
      "#4fb29e",
      "#2f9a84",
      "#1f7d6a",
      "#166355",
      "#114c42",
      "#0c372f",
    ],
    slate: [
      "#f4f6f8",
      "#e4e8ed",
      "#c8d0da",
      "#a7b3c2",
      "#8796a9",
      "#6b7c91",
      "#556575",
      "#44515f",
      "#363f4a",
      "#282f37",
    ],
  },
  other: {
    appBg: "linear-gradient(165deg, #e8eef4 0%, #f2f5f8 42%, #dfe9e6 100%)",
  },
});
