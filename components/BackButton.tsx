import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router } from "expo-router";
import React from "react";
import { StyleSheet, TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useThemeColors } from "@/hooks/use-theme-color";

interface BackButtonProps {
  /** Override the default top position (defaults to safeArea.top + 14) */
  top?: number;
}

export function BackButton({ top }: BackButtonProps) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const resolvedTop = top ?? insets.top + 14;

  return (
    <TouchableOpacity
      style={[
        styles.btn,
        {
          top: resolvedTop,
          backgroundColor: colors.card,
          borderColor: colors.border,
        },
      ]}
      onPress={() => router.back()}
      hitSlop={10}
      activeOpacity={0.7}
    >
      <MaterialIcons name="arrow-back-ios" size={16} color={colors.text} style={styles.icon} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    position: "absolute",
    left: 16,
    zIndex: 20,
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  icon: {
    marginLeft: 3, // optical centering for arrow-back-ios
  },
});
