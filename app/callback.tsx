import * as WebBrowser from "expo-web-browser";
import React from "react";
import { ActivityIndicator, View } from "react-native";

/**
 * Android OAuth callback screen.
 *
 * maybeCompleteAuthSession() detects that this page is the OAuth redirect,
 * closes the Chrome Custom Tab, and resolves the pending useAuthRequest
 * promise in useSpotifyAuth with type "success" and the auth params.
 *
 * The useEffect in pomodoro.tsx watching `response` then calls
 * exchangeCodeForToken() to complete the flow. Nothing else happens here.
 */
WebBrowser.maybeCompleteAuthSession();

export default function CallbackScreen() {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#000",
      }}
    >
      <ActivityIndicator size="large" color="#1DB954" />
    </View>
  );
}
