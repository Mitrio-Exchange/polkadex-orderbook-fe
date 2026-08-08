import { useEffect, useState } from "react";

type Theme = "dark" | "light";
type UpDown = "greenup" | "redup";

const root = () => document.documentElement;

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(
    () => (localStorage.getItem("nova-theme") as Theme) || "dark"
  );
  useEffect(() => {
    root().setAttribute("data-theme", theme);
    localStorage.setItem("nova-theme", theme);
  }, [theme]);
  return { theme, setTheme };
}

export function useUpDown() {
  const [updown, setUpDown] = useState<UpDown>(
    () => (localStorage.getItem("nova-updown") as UpDown) || "greenup"
  );
  useEffect(() => {
    root().setAttribute("data-updown", updown);
    localStorage.setItem("nova-updown", updown);
  }, [updown]);
  return { updown, setUpDown };
}
