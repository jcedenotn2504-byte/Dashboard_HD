import React from "react";
import ReactDOM from "react-dom/client";
import { CssBaseline, ThemeProvider, createTheme } from "@mui/material";
import App from "./App";
import "./styles.css";

const theme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#244b6b"
    },
    secondary: {
      main: "#7a4a6c"
    },
    background: {
      default: "#f4f7f8",
      paper: "#ffffff"
    },
    success: {
      main: "#1d7a46"
    },
    warning: {
      main: "#b36b00"
    },
    error: {
      main: "#b42318"
    }
  },
  shape: {
    borderRadius: 2
  },
  typography: {
    fontFamily: "Inter, Segoe UI, Arial, sans-serif",
    h1: { fontSize: "1.55rem", fontWeight: 700, letterSpacing: 0 },
    h2: { fontSize: "1.15rem", fontWeight: 700, letterSpacing: 0 },
    button: { textTransform: "none", fontWeight: 700, letterSpacing: 0 }
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: { minHeight: 38 }
      }
    },
    MuiTableCell: {
      styleOverrides: {
        head: { fontWeight: 700, backgroundColor: "#eef4f4" }
      }
    }
  }
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  </React.StrictMode>
);
