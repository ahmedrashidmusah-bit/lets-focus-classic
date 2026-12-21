import { Tabs } from "expo-router";
import React from "react";

import { HapticTab } from "@/components/haptic-tab";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";

export default function TabLayout() {
  const colorScheme = useColorScheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors[colorScheme ?? "light"].tint,
        headerShown: false,
        tabBarButton: HapticTab,
      }}
    >
      {/* Hidden — redirect index to home */}
      <Tabs.Screen name="index" options={{ href: null }} />

      {/* ── Tab 1: Home ── */}
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarIcon: ({ color }) => (
            <IconSymbol size={26} name="house.fill" color={color} />
          ),
        }}
      />

      {/* ── Tab 2: Tasks ── */}
      <Tabs.Screen
        name="tasks"
        options={{
          title: "Tasks",
          tabBarIcon: ({ color }) => (
            <IconSymbol size={26} name="checklist" color={color} />
          ),
        }}
      />

      {/* ── Tab 3: Planner (key feature) ── */}
      <Tabs.Screen
        name="planner"
        options={{
          title: "Planner",
          tabBarIcon: ({ color }) => (
            <IconSymbol size={26} name="calendar" color={color} />
          ),
        }}
      />

      {/* ── Tab 4: More (center) ── */}
      <Tabs.Screen
        name="more"
        options={{
          title: "More",
          tabBarIcon: ({ color }) => (
            <IconSymbol size={26} name="ellipsis.circle.fill" color={color} />
          ),
        }}
      />

      {/* ── Tab 5: Focus ── */}
      <Tabs.Screen
        name="pomodoro"
        options={{
          title: "Focus",
          tabBarIcon: ({ color }) => (
            <IconSymbol size={26} name="timer" color={color} />
          ),
        }}
      />

      {/* ── Hidden from tab bar — accessible via More or deep links ── */}
      <Tabs.Screen name="history"   options={{ href: null }} />
      <Tabs.Screen name="analytics" options={{ href: null }} />
      <Tabs.Screen name="settings"  options={{ href: null }} />

      {/* ── Modal / secondary routes ── */}
      <Tabs.Screen name="create"     options={{ href: null }} />
      <Tabs.Screen name="categories" options={{ href: null }} />
    </Tabs>
  );
}
