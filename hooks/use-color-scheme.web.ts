/**
 * Web version of the color scheme hook.
 *
 * Metro resolves this file instead of use-color-scheme.ts when running on web.
 * It MUST respect the user's in-app theme preference (light / dark / system)
 * stored via ThemeContext — otherwise the Appearance setting has no effect
 * on web. Behaviour is identical to the native version.
 */
import { useAppTheme } from "@/context/ThemeContext";

export function useColorScheme() {
  try {
     
    return useAppTheme().colorScheme;
  } catch {
    // Provider not yet mounted — return null so callers default to "light"
    return null;
  }
}
