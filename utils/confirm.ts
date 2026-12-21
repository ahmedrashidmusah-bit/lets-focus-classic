import { Alert, Platform } from "react-native";

/**
 * Cross-platform confirmation dialog.
 *
 * iOS / Android use the native Alert.alert.
 * Web cannot: react-native-web ships `Alert.alert()` as an empty stub
 * (node_modules/react-native-web/dist/exports/Alert/index.js), so any action
 * placed inside an Alert button callback silently never runs in a browser.
 * window.confirm() is used there instead so the same flow works everywhere.
 *
 * Resolves `true` when the user confirms, `false` when they cancel or dismiss.
 */
export function confirmAsync(
  title: string,
  message: string,
  options: { okLabel?: string; cancelLabel?: string } = {},
): Promise<boolean> {
  const { okLabel = "OK", cancelLabel = "Cancel" } = options;

  if (Platform.OS === "web") {
    if (typeof window === "undefined" || typeof window.confirm !== "function") {
      return Promise.resolve(false);
    }
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }

  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: cancelLabel, style: "cancel", onPress: () => resolve(false) },
        { text: okLabel, style: "destructive", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * Cross-platform one-way message. Web has no Alert.alert implementation, so
 * window.alert() is used there instead of silently dropping the message.
 */
export function notify(title: string, message: string): void {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && typeof window.alert === "function") {
      window.alert(`${title}\n\n${message}`);
    }
    return;
  }
  Alert.alert(title, message);
}