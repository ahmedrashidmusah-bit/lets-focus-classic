import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
} from "react";
import { useColorScheme as useSystemColorScheme } from "react-native";

type ColorScheme = "light" | "dark";
type ThemePreference = "system" | "light" | "dark";

interface ThemeContextValue {
  /** The resolved scheme actually in use (never "system") */
  colorScheme: ColorScheme;
  /** The user's stored preference — "system" | "light" | "dark" */
  preference: ThemePreference;
  /** Cycle through light → dark → system, or set explicitly */
  setPreference: (pref: ThemePreference) => void;
  /** True once the saved preference has been read from AsyncStorage */
  isThemeLoaded: boolean;
}

const STORAGE_KEY = "@theme/preference";

const ThemeContext = createContext<ThemeContextValue>({
  colorScheme: "light",
  preference: "system",
  setPreference: () => {},
  isThemeLoaded: false,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useSystemColorScheme() ?? "light";
  const [preference, setPreferenceState] = useState<ThemePreference>("system");
  const [isThemeLoaded, setIsThemeLoaded] = useState(false);

  // Load saved preference on mount
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((val) => {
      if (val === "light" || val === "dark" || val === "system") {
        setPreferenceState(val);
      }
      setIsThemeLoaded(true);
    });
  }, []);

  const setPreference = useCallback((pref: ThemePreference) => {
    setPreferenceState(pref);
    AsyncStorage.setItem(STORAGE_KEY, pref);
  }, []);

  const colorScheme: ColorScheme =
    preference === "system" ? system : preference;

  return (
    <ThemeContext.Provider
      value={{ colorScheme, preference, setPreference, isThemeLoaded }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  return useContext(ThemeContext);
}
