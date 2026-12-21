import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import * as AuthSession from "expo-auth-session";
import { useCallback } from "react";
import { Platform } from "react-native";

// ─── Constants ───────────────────────────────────────────────────────────────

// Your own Spotify app's client ID (https://developer.spotify.com/dashboard). Spotify is optional.
const CLIENT_ID = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID ?? "";

// ─── Redirect URI ─────────────────────────────────────────────────────────────
//
// Each platform needs a different URI registered in the Spotify Dashboard:
//
//   Native (iOS / Android):
//     letsfocusclassic://callback
//     → custom scheme deep link, registered in app.json intentFilters
//
//   Web (local dev, e.g. npm start → press w):
//     http://localhost:8081/callback
//     → must be added to Spotify Dashboard redirect URIs
//
//   Web (production deployment):
//     https://your-domain.com/callback
//     → must also be added to Spotify Dashboard redirect URIs
//
// makeRedirectUri() computes the correct URL for the current environment
// on web. On native we always hardcode the custom scheme because
// makeRedirectUri() in Expo Go returns an exp:// URI that won't match.
//
// TO ADD THE WEB URI TO SPOTIFY DASHBOARD:
//   1. Go to https://developer.spotify.com/dashboard
//   2. Open your app → Edit Settings
//   3. Add these Redirect URIs:
//        letsfocusclassic://callback          (native)
//        http://localhost:8081/callback (web dev)
//   4. Save
//
export const REDIRECT_URI =
  Platform.OS === "web"
    ? AuthSession.makeRedirectUri({ path: "callback" })
    : "letsfocusclassic://callback";

const STORAGE_VERIFIER = "@spotify/pkce_verifier";
const STORAGE_STATE = "@spotify/oauth_state";
const STORAGE_TOKEN = "@spotify/access_token";
const STORAGE_PROFILE = "@spotify/profile";
const STORAGE_LAST_CODE = "@spotify/last_processed_code";

const discovery = {
  authorizationEndpoint: "https://accounts.spotify.com/authorize",
  tokenEndpoint: "https://accounts.spotify.com/api/token",
};

const SCOPES = [
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-currently-playing",
  "streaming",
  "user-read-email",
  "user-read-private",
  "user-read-playback-position", // for progress_ms on episodes/tracks
];

// ─── Types ────────────────────────────────────────────────────────────────────

export type SpotifyProfile = {
  display_name?: string;
  images?: { url: string; height: number | null; width: number | null }[];
  [key: string]: unknown;
};

export type SpotifyAuthResult =
  | { success: true; accessToken: string; profile: SpotifyProfile | null }
  | { success: false; error: string };

type RawParams = Record<string, string | string[] | undefined>;

// ─── Storage helpers ──────────────────────────────────────────────────────────

export async function saveSpotifySession(
  accessToken: string,
  profile: SpotifyProfile,
): Promise<void> {
  await AsyncStorage.multiSet([
    [STORAGE_TOKEN, accessToken],
    [STORAGE_PROFILE, JSON.stringify(profile)],
  ]);
}

export async function clearSpotifySession(): Promise<void> {
  await AsyncStorage.multiRemove([
    STORAGE_TOKEN,
    STORAGE_PROFILE,
    STORAGE_VERIFIER,
    STORAGE_STATE,
    STORAGE_LAST_CODE,
  ]);
}

export async function loadSpotifySession(): Promise<{
  accessToken: string;
  profile: SpotifyProfile | null;
} | null> {
  const [[, token], [, profileJson]] = await AsyncStorage.multiGet([
    STORAGE_TOKEN,
    STORAGE_PROFILE,
  ]);
  if (!token) return null;
  let profile: SpotifyProfile | null = null;
  if (profileJson) {
    try {
      profile = JSON.parse(profileJson);
    } catch {
      /* ignore */
    }
  }
  return { accessToken: token, profile };
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function formatExchangeError(error: unknown): string {
  const e = error as {
    response?: { data?: { error_description?: string; error?: string } };
    message?: string;
  };
  return (
    e?.response?.data?.error_description ??
    e?.response?.data?.error ??
    e?.message ??
    "Spotify sign-in failed."
  );
}

// ─── Core token exchange ──────────────────────────────────────────────────────

/**
 * Exchange an auth code for an access token and fetch the user profile.
 * Called once per auth flow — only from the useSpotifyAuth response handler.
 */
export async function exchangeCodeForToken(
  params: RawParams,
): Promise<SpotifyAuthResult> {
  const code = first(params.code);
  const state = first(params.state);
  const error = first(params.error);

  if (error) {
    return { success: false, error: first(params.error_description) ?? error };
  }

  if (!code) {
    return { success: false, error: "No authorization code received." };
  }

  // Deduplicate: if this exact code was already exchanged, return cached session.
  const [[, lastCode]] = await AsyncStorage.multiGet([STORAGE_LAST_CODE]);
  if (lastCode === code) {
    const existing = await loadSpotifySession();
    if (existing) return { success: true, ...existing };
  }

  const [[, verifier], [, savedState]] = await AsyncStorage.multiGet([
    STORAGE_VERIFIER,
    STORAGE_STATE,
  ]);

  if (!verifier) {
    return {
      success: false,
      error: "Login session expired. Please try connecting again.",
    };
  }

  if (savedState && state && savedState !== state) {
    return {
      success: false,
      error: "Security check failed. Please try again.",
    };
  }

  try {
    const tokenResponse = await AuthSession.exchangeCodeAsync(
      {
        clientId: CLIENT_ID,
        code,
        redirectUri: REDIRECT_URI,
        extraParams: { code_verifier: verifier },
      },
      { tokenEndpoint: discovery.tokenEndpoint },
    );

    const accessToken = tokenResponse.accessToken;
    if (!accessToken) {
      return {
        success: false,
        error: "Spotify did not return an access token.",
      };
    }

    const profileRes = await axios.get<SpotifyProfile>(
      "https://api.spotify.com/v1/me",
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );

    await saveSpotifySession(accessToken, profileRes.data);
    await AsyncStorage.setItem(STORAGE_LAST_CODE, code);

    // Clean up PKCE verifier — no longer needed.
    await AsyncStorage.multiRemove([STORAGE_VERIFIER, STORAGE_STATE]);

    return { success: true, accessToken, profile: profileRes.data };
  } catch (err) {
    return { success: false, error: formatExchangeError(err) };
  }
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

/**
 * useSpotifyAuth
 *
 * Wraps expo-auth-session's useAuthRequest for Spotify PKCE.
 * - `response` is set by useAuthRequest when the browser redirects back.
 *   On Android this happens via maybeCompleteAuthSession() in callback.tsx.
 * - Call `promptAsync()` to open the Spotify login browser.
 * - Watch `response` in a useEffect and call `exchangeCodeForToken(response.params)`
 *   when `response.type === "success"`.
 */
export function useSpotifyAuth() {
  const [request, response, promptAsyncExpo] = AuthSession.useAuthRequest(
    {
      clientId: CLIENT_ID,
      scopes: SCOPES,
      redirectUri: REDIRECT_URI,
      usePKCE: true,
      responseType: AuthSession.ResponseType.Code,
    },
    discovery,
  );

  const promptAsync = useCallback(
    async (options?: AuthSession.AuthRequestPromptOptions) => {
      if (!request) return { type: "cancel" } as AuthSession.AuthSessionResult;

      // Save PKCE verifier before opening the browser so it survives
      // any Android process death during the auth flow.
      await AsyncStorage.multiSet([
        [STORAGE_VERIFIER, request.codeVerifier ?? ""],
        [STORAGE_STATE, request.state ?? ""],
      ]);

      const browserOptions: AuthSession.AuthRequestPromptOptions =
        Platform.OS === "android"
          ? { showInRecents: false, createTask: false, ...options }
          : { ...options };

      return promptAsyncExpo(browserOptions);
    },
    [request, promptAsyncExpo],
  );

  return { request, response, promptAsync };
}
