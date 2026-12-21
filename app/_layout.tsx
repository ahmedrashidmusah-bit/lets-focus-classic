import { ThemeProvider, useAppTheme } from "@/context/ThemeContext";
import { TodoProvider, useTodos } from "@/context/TodoContext";
import {
    DarkTheme,
    DefaultTheme,
    ThemeProvider as NavThemeProvider,
} from "@react-navigation/native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Image, StyleSheet, Text, View } from "react-native";
import "react-native-reanimated";

// Keep the native splash visible until we explicitly hide it.
SplashScreen.preventAutoHideAsync().catch(() => {
  // If called too late (e.g. fast-refresh in development), ignore.
});

// ─── Startup screen ───────────────────────────────────────────────────────────
//
// Rendered on top of the fully-mounted app tree.
// - Fades in immediately so there is no blank flash after the native splash.
// - Waits for TodoContext.isLoaded (AsyncStorage read finished).
// - Then fades out and unmounts, revealing the ready app underneath.
// - Hides the native splash during its own fade-in so the transition is seamless.

interface StartupScreenProps {
  onReady: () => void;
}

function StartupScreen({ onReady }: StartupScreenProps) {
  const { isLoaded } = useTodos();
  const { colorScheme } = useAppTheme();
  const isDark = colorScheme === "dark";

  const opacity = useRef(new Animated.Value(0)).current;
  const [hiding, setHiding] = useState(false);

  // Fade in as soon as this component mounts, then hide the native splash.
  useEffect(() => {
    Animated.timing(opacity, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      // Native splash is gone — our screen is now fully visible.
      SplashScreen.hideAsync().catch(() => {});
    });
  }, [opacity]);

  // Dismiss only when BOTH conditions are true:
  //   1. At least 3 seconds have elapsed (minimum display time)
  //   2. AsyncStorage has finished loading (isLoaded)
  // We track each with a ref so the combined check can run from either trigger.
  const minTimeReached = useRef(false);
  const dataReady = useRef(false);

  function tryDismiss() {
    if (!minTimeReached.current || !dataReady.current || hiding) return;
    setHiding(true);
    Animated.timing(opacity, {
      toValue: 0,
      duration: 250,
      useNativeDriver: true,
    }).start(() => onReady());
  }

  // Minimum 3-second timer.
  useEffect(() => {
    const timer = setTimeout(() => {
      minTimeReached.current = true;
      tryDismiss();
    }, 3000);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // AsyncStorage ready signal.
  useEffect(() => {
    if (!isLoaded) return;
    dataReady.current = true;
    tryDismiss();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded]);

  const bg = isDark ? "#0d0d0d" : "#ffffff";
  const textColor = isDark ? "#ffffff" : "#111111";
  const subColor = isDark ? "#888888" : "#888888";

  return (
    <Animated.View style={[styles.overlay, { backgroundColor: bg, opacity }]}>
      <View style={styles.center}>
        {/* App icon */}
        <Image
          source={require("@/assets/images/icon.png")}
          style={styles.icon}
          resizeMode="contain"
        />

        {/* App name */}
        <Text style={[styles.appName, { color: textColor }]}>Let’s Focus</Text>

        {/* Subtle tagline */}
        <Text style={[styles.tagline, { color: subColor }]}>
          Getting things ready…
        </Text>
      </View>
      {/* Watermark */}
      <Text style={[styles.watermark, { color: subColor }]}>
        by: Ahmed Rashid Musah
      </Text>
    </Animated.View>
  );
}

// ─── Navigator ────────────────────────────────────────────────────────────────

function AppNavigator() {
  const { colorScheme } = useAppTheme();

  return (
    <NavThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="callback"
          options={{ headerShown: false, animation: "none" }}
        />
        <Stack.Screen
          name="modal"
          options={{ presentation: "modal", title: "Modal" }}
        />
      </Stack>
      <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
    </NavThemeProvider>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────

export const unstable_settings = {
  anchor: "(tabs)",
};

export default function RootLayout() {
  const [startupDone, setStartupDone] = useState(false);

  return (
    <ThemeProvider>
      <TodoProvider>
        {/* App mounts immediately underneath — navigation and data are ready
            by the time the startup screen finishes fading out. */}
        <AppNavigator />

        {/* Startup screen sits on top until isLoaded is true. */}
        {!startupDone && (
          <StartupScreen onReady={() => setStartupDone(true)} />
        )}
      </TodoProvider>
    </ThemeProvider>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    justifyContent: "center",
    alignItems: "center",
  },
  center: {
    alignItems: "center",
    gap: 14,
  },
  icon: {
    width: 88,
    height: 88,
    borderRadius: 20,
    marginBottom: 4,
  },
  appName: {
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  tagline: {
    fontSize: 14,
    fontWeight: "500",
    letterSpacing: 0.1,
  },
  watermark: {
    position: "absolute",
    bottom: 28,
    alignSelf: "center",
    fontSize: 12,
    fontWeight: "500",
    letterSpacing: 0.2,
  },
});
