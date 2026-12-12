"use client";

import { ThemeProvider as MuiThemeProvider, createTheme } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import type { ReactNode } from "react";

const theme = createTheme({
  palette: {
    mode: "dark",
    primary: {
      main: "#55d3b0",
    },
    background: { default: "#10191c", paper: "#1c292d" },
    text: { primary: "#eaf5f1", secondary: "#b4c2bf" },
  },
  typography: { fontFamily: "var(--font-inter), sans-serif" },
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <MuiThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </MuiThemeProvider>
  );
}
