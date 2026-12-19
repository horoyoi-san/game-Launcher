import { useContext } from "react";
import { ThemeContext } from "@hsr/components/themeController";

export const useChangeTheme = () => useContext(ThemeContext);