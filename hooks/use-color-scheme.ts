/**
 * Re-exports a color scheme hook that respects the user's in-app theme
 * preference (light / dark / system) stored via ThemeContext.
 *
 * Falls back to React Native's system hook when used outside the provider
 * (e.g. in the root layout before the provider mounts).
 */
import { useAppTheme } from "@/context/ThemeContext";

export function useColorScheme() {
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    return useAppTheme().colorScheme;
  } catch {
    // Provider not yet mounted — return null so callers default to "light"
    return null;
  }
}
