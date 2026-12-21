import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router } from "expo-router";
import React from "react";
import {
    Alert,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

import { useAppTheme } from "@/context/ThemeContext";
import { useTodos } from "@/context/TodoContext";
import { useThemeColors } from "@/hooks/use-theme-color";

type NavItem = {
  label: string;
  description: string;
  icon: React.ComponentProps<typeof MaterialIcons>["name"];
  route: string;
};

const NAV_ITEMS: NavItem[] = [
  {
    label: "History",
    description: "Completed and deleted tasks",
    icon: "history",
    route: "/history",
  },
  {
    label: "Analytics",
    description: "Focus stats and completion rates",
    icon: "bar-chart",
    route: "/analytics",
  },
];

export default function MoreScreen() {
  const colors = useThemeColors();
  const { preference, setPreference, colorScheme } = useAppTheme();
  const { resetData } = useTodos();

  const isDark = colorScheme === "dark";

  // The switch maps directly to the preference: ON = dark, OFF = light.
  // (Previously it cycled system → light → dark, so for users whose
  // system theme was light the first toggle visibly did nothing.)
  function handleThemeToggle(value: boolean) {
    setPreference(value ? "dark" : "light");
  }

  const themeLabel =
    preference === "system"
      ? "System default"
      : preference === "light"
        ? "Light"
        : "Dark";

  function confirmReset() {
    Alert.alert(
      "Reset local data",
      "This permanently removes active, completed, deleted, and focus-session records from this device.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Reset", style: "destructive", onPress: resetData },
      ],
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.title, { color: colors.text }]}>More</Text>

      {/* ── Navigation ── */}
      <Text style={[styles.section, { color: colors.subText }]}>EXPLORE</Text>

      {NAV_ITEMS.map((item) => (
        <TouchableOpacity
          key={item.route}
          style={[
            styles.row,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          onPress={() => router.push(item.route as any)}
          activeOpacity={0.7}
        >
          <View style={[styles.iconWrap, { backgroundColor: colors.border }]}>
            <MaterialIcons name={item.icon} size={20} color={colors.tint} />
          </View>
          <View style={styles.rowText}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>
              {item.label}
            </Text>
            <Text style={[styles.rowDesc, { color: colors.subText }]}>
              {item.description}
            </Text>
          </View>
          <MaterialIcons
            name="chevron-right"
            size={22}
            color={colors.subText}
          />
        </TouchableOpacity>
      ))}

      {/* ── Appearance ── */}
      <Text style={[styles.section, { color: colors.subText }]}>
        APPEARANCE
      </Text>

      <View
        style={[
          styles.row,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={[styles.iconWrap, { backgroundColor: colors.border }]}>
          <MaterialIcons
            name={isDark ? "dark-mode" : "light-mode"}
            size={20}
            color={colors.tint}
          />
        </View>
        <View style={styles.rowText}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            Appearance
          </Text>
          <Text style={[styles.rowDesc, { color: colors.subText }]}>
            {themeLabel}
          </Text>
        </View>
        <Switch
          value={isDark}
          onValueChange={handleThemeToggle}
          trackColor={{ false: colors.border, true: colors.tint }}
          thumbColor={isDark ? "#fff" : "#fff"}
        />
      </View>

      {/* ── Settings ── */}
      <Text style={[styles.section, { color: colors.subText }]}>SETTINGS</Text>

      <TouchableOpacity
        style={[
          styles.row,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
        onPress={() => router.push("/pomodoro")}
        activeOpacity={0.7}
      >
        <View style={[styles.iconWrap, { backgroundColor: colors.border }]}>
          <MaterialIcons name="timer" size={20} color={colors.tint} />
        </View>
        <View style={styles.rowText}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            Focus settings
          </Text>
          <Text style={[styles.rowDesc, { color: colors.subText }]}>
            Timer controls and Spotify connection
          </Text>
        </View>
        <MaterialIcons name="chevron-right" size={22} color={colors.subText} />
      </TouchableOpacity>

      <View
        style={[
          styles.row,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={[styles.iconWrap, { backgroundColor: colors.border }]}>
          <MaterialIcons name="notifications" size={20} color={colors.tint} />
        </View>
        <View style={styles.rowText}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            Task reminders
          </Text>
          <Text style={[styles.rowDesc, { color: colors.subText }]}>
            Permission is requested when a reminder is scheduled
          </Text>
        </View>
      </View>

      {/* ── Data ── */}
      <Text style={[styles.section, { color: colors.subText }]}>DATA</Text>

      <TouchableOpacity
        style={[
          styles.row,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
        onPress={confirmReset}
        activeOpacity={0.7}
      >
        <View
          style={[styles.iconWrap, { backgroundColor: colors.danger + "22" }]}
        >
          <MaterialIcons
            name="delete-outline"
            size={20}
            color={colors.danger}
          />
        </View>
        <View style={styles.rowText}>
          <Text style={[styles.rowLabel, { color: colors.danger }]}>
            Reset local data
          </Text>
          <Text style={[styles.rowDesc, { color: colors.subText }]}>
            Delete all records stored on this device
          </Text>
        </View>
      </TouchableOpacity>

      {/* ── About ── */}
      <Text style={[styles.about, { color: colors.subText }]}>
        Let’s Focus stores task and productivity data locally. Spotify access is
        optional and can be disconnected from Focus.
      </Text>

      {/* Watermark */}
      <Text style={[styles.watermark, { color: colors.subText }]}>
        by: Ahmed Rashid Musah
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 22, paddingTop: 64, paddingBottom: 48, gap: 8 },
  title: { fontSize: 32, fontWeight: "800", marginBottom: 4 },
  section: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
    marginTop: 16,
    marginBottom: 6,
    marginLeft: 2,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 14,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  rowText: { flex: 1 },
  rowLabel: { fontSize: 15, fontWeight: "700" },
  rowDesc: { fontSize: 12, marginTop: 2 },
  about: {
    fontSize: 13,
    lineHeight: 20,
    marginTop: 20,
    textAlign: "center",
  },
  watermark: {
    fontSize: 12,
    textAlign: "center",
    marginTop: 4,
    opacity: 0.8,
  },
});
