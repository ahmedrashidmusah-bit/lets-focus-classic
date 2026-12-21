import { useTodos } from "@/context/TodoContext";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { confirmAsync, notify } from "@/utils/confirm";
import {
    clearSpotifySession,
    exchangeCodeForToken,
    loadSpotifySession,
    SpotifyProfile,
    useSpotifyAuth,
} from "@/services/spotifyAuth";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import axios from "axios";
import { Audio } from "expo-av";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Modal,
    PanResponder,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    Vibration,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// ─── Types ────────────────────────────────────────────────────────────────────

type TimerMode = "work" | "shortBreak" | "longBreak";

interface SpotifyQueueItem {
  uri: string;
  name: string;
  artists: { name: string }[];
  album?: { name: string; images?: { url: string }[] };
  /** True 0-based index in the full Spotify queue — used for skip-counting */
  queuePosition: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatMs(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60).toString().padStart(2, "0");
  const s = (totalSec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

// ─── Seek bar ─────────────────────────────────────────────────────────────────

interface SeekBarProps {
  progressMs: number;
  durationMs: number;
  onSeek: (ms: number) => void;
  accentColor: string;
}

function SeekBar({ progressMs, durationMs, onSeek, accentColor }: SeekBarProps) {
  const barRef = useRef<View>(null);
  const [barWidth, setBarWidth] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [dragX, setDragX] = useState(0);
  const dragXRef = useRef(0);

  const ratio = durationMs > 0 ? clamp(progressMs / durationMs, 0, 1) : 0;
  const displayRatio = dragging ? clamp(dragX / barWidth, 0, 1) : ratio;
  const filled = displayRatio * barWidth;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        setDragging(true);
        const x = clamp(e.nativeEvent.locationX, 0, barWidth);
        dragXRef.current = x;
        setDragX(x);
      },
      onPanResponderMove: (e) => {
        const x = clamp(e.nativeEvent.locationX, 0, barWidth);
        dragXRef.current = x;
        setDragX(x);
      },
      onPanResponderRelease: () => {
        const seekMs = Math.round((dragXRef.current / barWidth) * durationMs);
        onSeek(seekMs);
        setDragging(false);
      },
      onPanResponderTerminate: () => setDragging(false),
    }),
  ).current;

  return (
    <View style={seekStyles.wrapper}>
      <Text style={[seekStyles.time, { color: "rgba(255,255,255,0.75)" }]}>
        {formatMs(dragging ? (dragX / barWidth) * durationMs : progressMs)}
      </Text>
      <View
        ref={barRef}
        style={seekStyles.track}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width || 1)}
        {...panResponder.panHandlers}
      >
        <View style={[seekStyles.filled, { width: filled, backgroundColor: accentColor }]} />
        <View
          style={[
            seekStyles.thumb,
            { left: filled - 7, backgroundColor: accentColor },
          ]}
        />
      </View>
      <Text style={[seekStyles.time, { color: "rgba(255,255,255,0.75)" }]}>
        {formatMs(durationMs)}
      </Text>
    </View>
  );
}

const seekStyles = StyleSheet.create({
  wrapper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 2,
  },
  time: { fontSize: 11, fontWeight: "500", minWidth: 34, textAlign: "center" },
  track: {
    flex: 1,
    height: 4,
    backgroundColor: "rgba(255,255,255,0.25)",
    borderRadius: 2,
    justifyContent: "center",
  },
  filled: { position: "absolute", left: 0, top: 0, height: 4, borderRadius: 2 },
  thumb: {
    position: "absolute",
    top: -5,
    width: 14,
    height: 14,
    borderRadius: 7,
  },
});

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function PomodoroScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const colors = {
    background: isDark ? "#111" : "#f2f2f2",
    card: isDark ? "#1e1e1e" : "white",
    text: isDark ? "white" : "#111",
    subText: isDark ? "#aaa" : "#555",
    spotifyGreen: "#1DB954",
    modalBg: isDark ? "#1a1a1a" : "#fff",
    listItem: isDark ? "#2a2a2a" : "#f5f5f5",
    listBorder: isDark ? "#333" : "#e5e5e5",
    border: isDark ? "#333" : "#ddd",
  };

  // ─── Auth (unchanged) ──────────────────────────────────────────────────────
  const { request, response, promptAsync } = useSpotifyAuth();

  // ─── Todos (unchanged) ────────────────────────────────────────────────────
  const {
    selectedTask,
    setAutoStartPomodoro,
    completeTodo,
    recordFocusSession,
    autoStartPomodoro,
  } = useTodos();

  // ─── Timer settings (unchanged) ───────────────────────────────────────────
  const [settings, setSettings] = useState({
    work: 25,
    shortBreak: 5,
    longBreak: 15,
    sessionGoal: 4,
    enableLongBreaks: true,
  });

  // ─── Timer state (unchanged) ──────────────────────────────────────────────
  const [timeLeft, setTimeLeft] = useState(settings.work * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [mode, setMode] = useState<TimerMode>("work");
  const [completedSessions, setCompletedSessions] = useState(0);

  // ─── Spotify core state ───────────────────────────────────────────────────
  const [spotifyToken, setSpotifyToken] = useState("");
  const [spotifyProfile, setSpotifyProfile] = useState<SpotifyProfile | null>(null);
  const [isSpotifyConnected, setIsSpotifyConnected] = useState(false);
  const [spotifyNowPlaying, setSpotifyNowPlaying] = useState<any>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [spotifyError, setSpotifyError] = useState<string | null>(null);
  // Whether the OAuth browser is open / token exchange is in flight
  const [isConnecting, setIsConnecting] = useState(false);
  // Whether polling has been intentionally stopped due to a fatal error
  const [pollingPaused, setPollingPaused] = useState(false);
  // Distinct error kind for rendering different recovery UI
  const [spotifyErrorKind, setSpotifyErrorKind] = useState<
    "none" | "expired" | "forbidden" | "rateLimit" | "generic"
  >("none");
  // In-card queue error (replaces Alert)
  const [queueError, setQueueError] = useState<string | null>(null);

  // ─── Queue state (unchanged) ──────────────────────────────────────────────
  const [queue, setQueue] = useState<SpotifyQueueItem[]>([]);
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueModalVisible, setQueueModalVisible] = useState(false);
  const [queueSearch, setQueueSearch] = useState("");
  const [isSkipping, setIsSkipping] = useState(false);
  const nowPlayingUri: string | null = spotifyNowPlaying?.item?.uri ?? null;

  const filteredQueue = queueSearch.trim()
    ? queue.filter((item) => {
        const q = queueSearch.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.artists?.some((a) => a.name.toLowerCase().includes(q))
        );
      })
    : queue;

  // ─── UI state ─────────────────────────────────────────────────────────────
  const [isSettingsVisible, setIsSettingsVisible] = useState(false);
  const [spotifyExpanded, setSpotifyExpanded] = useState(false);
  const insets = useSafeAreaInsets();

  // ─── Seek state (new) ─────────────────────────────────────────────────────
  const [isSeeking, setIsSeeking] = useState(false);

  // ─── Timer engine (unchanged) ─────────────────────────────────────────────
  async function playAlertSound() {
    try {
      Vibration.vibrate(500);
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync(
        require("@/assets/sounds/alert.mp3"),
      );
      await sound.playAsync();
    } catch (e) {
      console.log("Sound Error", e);
    }
  }

  useEffect(() => {
    if (!isRunning) return;
    if (timeLeft > 0) {
      const timer = setTimeout(() => setTimeLeft((t) => t - 1), 1000);
      return () => clearTimeout(timer);
    }
    playAlertSound();
    if (mode === "work") {
      const newCount = completedSessions + 1;
      setCompletedSessions(newCount);
      recordFocusSession(settings.work, selectedTask?.id);
      Alert.alert("Break Time ☕", "Focus session completed");
      if (newCount >= settings.sessionGoal) {
        setIsRunning(false);
        Alert.alert("Goal Reached 🎉", `Completed ${settings.sessionGoal} sessions`);
      } else {
        const useLong = settings.enableLongBreaks && newCount % 4 === 0;
        setMode(useLong ? "longBreak" : "shortBreak");
        setTimeLeft((useLong ? settings.longBreak : settings.shortBreak) * 60);
      }
    } else {
      Alert.alert("Focus Time 🎯", "Break finished");
      setMode("work");
      setTimeLeft(settings.work * 60);
    }
  }, [isRunning, timeLeft, mode, completedSessions, settings, recordFocusSession, selectedTask?.id]);

  const resetTimer = useCallback(() => {
    setIsRunning(false);
    setMode("work");
    setCompletedSessions(0);
    setTimeLeft(settings.work * 60);
  }, [settings.work]);

  useEffect(() => { if (selectedTask) resetTimer(); }, [selectedTask, resetTimer]);

  useEffect(() => {
    if (autoStartPomodoro && selectedTask) {
      setIsRunning(true);
      setAutoStartPomodoro(false);
    }
  }, [autoStartPomodoro, selectedTask, setAutoStartPomodoro]);

  // ─── Spotify session helpers (unchanged) ──────────────────────────────────
  const applySpotifySession = useCallback(
    (accessToken: string, profile: SpotifyProfile | null) => {
      setSpotifyToken(accessToken);
      setSpotifyProfile(profile);
      setIsSpotifyConnected(true);
      setSpotifyError(null);
    },
    [],
  );

  const clearSpotifyState = useCallback(() => {
    setSpotifyToken("");
    setSpotifyProfile(null);
    setIsSpotifyConnected(false);
    setSpotifyNowPlaying(null);
    setIsPlaying(false);
    setSpotifyError(null);
    setSpotifyErrorKind("none");
    setPollingPaused(false);
    setQueue([]);
    setQueueError(null);
  }, []);

  const refreshSpotifyFromStorage = useCallback(async () => {
    const session = await loadSpotifySession();
    if (!session) { clearSpotifyState(); return; }
    try {
      const res = await axios.get<SpotifyProfile>("https://api.spotify.com/v1/me", {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      applySpotifySession(session.accessToken, res.data);
    } catch {
      await clearSpotifySession();
      clearSpotifyState();
    }
  }, [applySpotifySession, clearSpotifyState]);

  async function disconnectSpotify() {
    await clearSpotifySession();
    clearSpotifyState();
  }

  useEffect(() => { refreshSpotifyFromStorage(); }, [refreshSpotifyFromStorage]);
  useFocusEffect(useCallback(() => { refreshSpotifyFromStorage(); }, [refreshSpotifyFromStorage]));
  useEffect(() => { if (isSpotifyConnected) setSpotifyExpanded(true); }, [isSpotifyConnected]);

  // ─── Auth response handler ────────────────────────────────────────────────
  useEffect(() => {
    if (!response) return;

    // User cancelled the browser — return quietly to disconnected state
    if (response.type === "cancel" || response.type === "dismiss") {
      setIsConnecting(false);
      return;
    }

    if (response.type !== "success") {
      setIsConnecting(false);
      return;
    }

    (async () => {
      const result = await exchangeCodeForToken(response.params);
      setIsConnecting(false);
      if (result.success) {
        applySpotifySession(result.accessToken, result.profile);
      } else {
        // Show the error inside the card, not in an Alert
        const msg = result.error ?? "";
        const status = (response.params as any)?.error ?? "";
        if (
          status === "access_denied" ||
          msg.toLowerCase().includes("403") ||
          msg.toLowerCase().includes("forbidden") ||
          msg.toLowerCase().includes("not allowed")
        ) {
          setSpotifyErrorKind("forbidden");
          setSpotifyError("Spotify isn't available for this account yet.");
        } else {
          setSpotifyErrorKind("generic");
          setSpotifyError("Couldn't connect to Spotify. Please try again.");
        }
      }
    })();
  }, [response, applySpotifySession]);

  // ─── Connect ──────────────────────────────────────────────────────────────
  async function connectSpotify() {
    if (!request || isConnecting) return;
    setIsConnecting(true);
    setSpotifyError(null);
    setSpotifyErrorKind("none");
    try {
      const result = await promptAsync();
      // Cancel/dismiss is handled in the response useEffect above
      if (result.type === "error") {
        setIsConnecting(false);
        setSpotifyErrorKind("generic");
        setSpotifyError("Couldn't open Spotify sign-in. Please try again.");
      }
    } catch {
      setIsConnecting(false);
      setSpotifyErrorKind("generic");
      setSpotifyError("Couldn't reach Spotify right now. Please try again.");
    }
  }

  // ─── Now playing ──────────────────────────────────────────────────────────
  const fetchNowPlaying = useCallback(async () => {
    if (!spotifyToken || pollingPaused) return;
    try {
      const [nowRes, playerRes] = await Promise.all([
        axios.get("https://api.spotify.com/v1/me/player/currently-playing", {
          headers: { Authorization: `Bearer ${spotifyToken}` },
        }),
        axios.get("https://api.spotify.com/v1/me/player", {
          headers: { Authorization: `Bearer ${spotifyToken}` },
        }),
      ]);
      setSpotifyNowPlaying(nowRes.data);
      setIsPlaying(!!playerRes.data?.is_playing);
      // Clear any previous transient error once a successful response arrives
      if (spotifyErrorKind !== "none") {
        setSpotifyError(null);
        setSpotifyErrorKind("none");
      }
    } catch (e: any) {
      const status: number = e?.response?.status ?? 0;

      if (status === 401) {
        // Token expired — stop polling, clear session, prompt reconnect
        setPollingPaused(true);
        await clearSpotifySession();
        clearSpotifyState();
        setSpotifyErrorKind("expired");
        setSpotifyError("Your Spotify session has expired.");
        setIsSpotifyConnected(false);
        return;
      }

      if (status === 403) {
        setPollingPaused(true);
        setSpotifyErrorKind("forbidden");
        setSpotifyError("Spotify isn't available for this account yet.");
        setSpotifyNowPlaying(null);
        setIsPlaying(false);
        return;
      }

      if (status === 429) {
        // Rate limited — pause polling temporarily, do not loop
        setPollingPaused(true);
        setSpotifyErrorKind("rateLimit");
        setSpotifyError("Spotify is busy right now. Tap retry in a moment.");
        setSpotifyNowPlaying(null);
        setIsPlaying(false);
        return;
      }

      // Generic / network error — show message but keep polling alive
      // so it recovers automatically when connectivity returns
      setSpotifyErrorKind("generic");
      setSpotifyError("Spotify couldn't be reached right now.");
      setSpotifyNowPlaying(null);
      setIsPlaying(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotifyToken, pollingPaused, clearSpotifyState]);

  useEffect(() => {
    if (!isSpotifyConnected || !spotifyToken) return;
    fetchNowPlaying();
    const interval = setInterval(fetchNowPlaying, 5000);
    return () => clearInterval(interval);
  }, [isSpotifyConnected, spotifyToken, fetchNowPlaying]);

  // ─── Playback controls (unchanged) ────────────────────────────────────────
  async function playMusic() {
    if (!spotifyToken) return;
    try {
      await axios.put("https://api.spotify.com/v1/me/player/play", {}, {
        headers: { Authorization: `Bearer ${spotifyToken}` },
      });
      await fetchNowPlaying();
    } catch (e) { console.log("Play Error", e); }
  }

  async function pauseMusic() {
    if (!spotifyToken) return;
    try {
      await axios.put("https://api.spotify.com/v1/me/player/pause", {}, {
        headers: { Authorization: `Bearer ${spotifyToken}` },
      });
    } catch (e) { console.log("Pause Error", e); }
  }

  async function nextSong() {
    if (!spotifyToken) return;
    try {
      await axios.post("https://api.spotify.com/v1/me/player/next", {}, {
        headers: { Authorization: `Bearer ${spotifyToken}` },
      });
      setTimeout(fetchNowPlaying, 500);
    } catch (e) { console.log("Next Error", e); }
  }

  async function previousSong() {
    if (!spotifyToken) return;
    try {
      await axios.post("https://api.spotify.com/v1/me/player/previous", {}, {
        headers: { Authorization: `Bearer ${spotifyToken}` },
      });
      setTimeout(fetchNowPlaying, 500);
    } catch (e) { console.log("Previous Error", e); }
  }

  // ─── Seek (new) ───────────────────────────────────────────────────────────
  async function seekTo(ms: number) {
    if (!spotifyToken) return;
    setIsSeeking(true);
    try {
      await axios.put(
        `https://api.spotify.com/v1/me/player/seek?position_ms=${Math.round(ms)}`,
        {},
        { headers: { Authorization: `Bearer ${spotifyToken}` } },
      );
      setTimeout(() => { fetchNowPlaying(); setIsSeeking(false); }, 400);
    } catch (e: any) {
      setIsSeeking(false);
      const msg = e?.response?.data?.error?.message ?? "";
      // Gracefully handle non-premium / no active device
      if (e?.response?.status === 403 || e?.response?.status === 404) return;
      console.log("Seek Error", msg);
    }
  }

  // ─── Queue (unchanged) ────────────────────────────────────────────────────
  async function loadQueue() {
    if (!spotifyToken) return;
    setQueueLoading(true);
    setQueueError(null);
    try {
      const res = await axios.get<{ queue: Omit<SpotifyQueueItem, "queuePosition">[] }>(
        "https://api.spotify.com/v1/me/player/queue",
        { headers: { Authorization: `Bearer ${spotifyToken}` } },
      );
      const tagged: SpotifyQueueItem[] = (res.data.queue ?? []).map((item, i) => ({
        ...item,
        queuePosition: i,
      }));
      setQueue(tagged);
    } catch {
      setQueueError("Couldn't load your queue.");
    } finally {
      setQueueLoading(false);
    }
  }

  async function playQueueTrack(item: SpotifyQueueItem) {
    if (!spotifyToken || isSkipping) return;
    const skipsNeeded = item.queuePosition + 1;
    setIsSkipping(true);
    try {
      for (let i = 0; i < skipsNeeded; i++) {
        await axios.post("https://api.spotify.com/v1/me/player/next", {}, {
          headers: { Authorization: `Bearer ${spotifyToken}` },
        });
        if (i < skipsNeeded - 1) {
          await new Promise((resolve) => setTimeout(resolve, 350));
        }
      }
      setTimeout(async () => {
        await fetchNowPlaying();
        await loadQueue();
        setIsSkipping(false);
      }, 700);
    } catch (e: any) {
      setIsSkipping(false);
      setQueueError(
        e?.response?.data?.error?.message ??
          "Could not skip to that track. Make sure Spotify is open on a device.",
      );
    }
  }

  async function openQueue() {
    setQueue([]);
    setQueueSearch("");
    setQueueModalVisible(true);
    await loadQueue();
  }

  // ─── End task (cross-platform) ─────────────────────────────────────────────────
  async function handleEndTask() {
    const confirmed = await confirmAsync(
      "End Task",
      "Are you sure you want to end this task?",
      { okLabel: "End Task" },
    );

    // Cancel -> leave every piece of state exactly as it is.
    if (!confirmed) return;

    setIsRunning(false);
    setCompletedSessions(0);
    setMode("work");
    setTimeLeft(settings.work * 60);
    setAutoStartPomodoro(false);
    if (selectedTask) completeTodo(selectedTask.id);

    notify("Task Ended", "Pomodoro session finished");
  }

  // ─── Derived display values ────────────────────────────────────────────────
  function formatTime(seconds: number) {
    const m = Math.floor(seconds / 60).toString().padStart(2, "0");
    const s = (seconds % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  }

  const modeLabel =
    mode === "work" ? "Focus" : mode === "shortBreak" ? "Short break" : "Long break";

  const track = spotifyNowPlaying?.item ?? null;
  const albumArt: string | null =
    track?.album?.images?.[0]?.url ?? null;
  const trackName: string | null = track?.name ?? null;
  const artistName: string | null =
    track?.artists?.map((a: { name: string }) => a.name).join(", ") ?? null;
  const albumName: string | null = track?.album?.name ?? null;
  const progressMs: number = spotifyNowPlaying?.progress_ms ?? 0;
  const durationMs: number = track?.duration_ms ?? 0;

  const profileImage: string | null =
    (spotifyProfile?.images as any)?.[0]?.url ?? null;

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Settings gear */}
      <TouchableOpacity
        style={[styles.settingsBtn, { top: insets.top + 12 }]}
        onPress={() => setIsSettingsVisible(true)}
        hitSlop={12}
      >
        <MaterialIcons name="settings" size={22} color={colors.subText} />
      </TouchableOpacity>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: insets.top + 56, paddingBottom: insets.bottom + 32 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Timer section (unchanged layout) ── */}
        <View style={styles.timerSection}>
          <Text style={[styles.modeLabel, { color: colors.subText }]}>{modeLabel}</Text>

          <View style={styles.sessionRow}>
            <Text style={[styles.sessionText, { color: colors.subText }]}>
              Session {completedSessions} / {settings.sessionGoal}
            </Text>
            <TouchableOpacity
              hitSlop={8}
              onPress={() =>
                Alert.alert(
                  "Sessions",
                  "Sessions are completed focus cycles before a task is finished.\n\nExample: 4 sessions = four completed work timers.",
                )
              }
            >
              <MaterialIcons name="info-outline" size={16} color="dodgerblue" />
            </TouchableOpacity>
          </View>

          {selectedTask ? (
            <Text style={[styles.task, { color: colors.text }]} numberOfLines={2}>
              {selectedTask.text}
            </Text>
          ) : null}

          <Text style={[styles.timer, { color: colors.text }]}>{formatTime(timeLeft)}</Text>

          <View style={styles.row}>
            <TouchableOpacity
              style={[styles.button, styles.primaryBtn]}
              onPress={() => setIsRunning((r) => !r)}
            >
              <Text style={styles.buttonText}>{isRunning ? "Pause" : "Start"}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.button, styles.resetBtn]} onPress={resetTimer}>
              <Text style={styles.buttonText}>Reset</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.endTaskBtn} onPress={handleEndTask}>
            <Text style={styles.buttonText}>End Task</Text>
          </TouchableOpacity>
        </View>

        {/* ── Spotify card ── */}
        <View style={[styles.spotifyCard, { backgroundColor: "#121212" }]}>

          {/* Card header — always visible */}
          <TouchableOpacity
            style={styles.cardHeader}
            onPress={() => setSpotifyExpanded((v) => !v)}
            activeOpacity={0.8}
          >
            <View style={styles.cardHeaderLeft}>
              {/* Spotify wordmark dot */}
              <View style={[styles.spotifyDot, { backgroundColor: colors.spotifyGreen }]} />
              <Text style={styles.cardHeaderTitle}>Music</Text>
              {isSpotifyConnected && (
                <View style={[styles.connectedPill, { backgroundColor: colors.spotifyGreen + "22" }]}>
                  <View style={[styles.connectedDot, { backgroundColor: colors.spotifyGreen }]} />
                  <Text style={[styles.connectedLabel, { color: colors.spotifyGreen }]}>
                    Connected
                  </Text>
                </View>
              )}
            </View>
            <MaterialIcons
              name={spotifyExpanded ? "keyboard-arrow-up" : "keyboard-arrow-down"}
              size={22}
              color="rgba(255,255,255,0.5)"
            />
          </TouchableOpacity>

          {spotifyExpanded && (
            <>
              {!isSpotifyConnected ? (
                /* ── Disconnected / error state ── */
                <View style={styles.disconnectedBody}>
                  {/* Forbidden — not an approved Spotify user */}
                  {spotifyErrorKind === "forbidden" ? (
                    <>
                      <View style={styles.disconnectedIcon}>
                        <MaterialIcons name="block" size={28} color="rgba(255,255,255,0.25)" />
                      </View>
                      <Text style={styles.disconnectedTitle}>
                        Spotify isn’t available for this account yet.
                      </Text>
                      <Text style={styles.disconnectedSub}>
                        Spotify currently limits this app to approved users.
                        You can continue using Smart Focus without Spotify.
                      </Text>
                      <TouchableOpacity
                        style={styles.continueBtn}
                        onPress={() => {
                          setSpotifyError(null);
                          setSpotifyErrorKind("none");
                        }}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.continueBtnText}>Continue without Spotify</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.connectBtn, { marginTop: 6 }]}
                        onPress={connectSpotify}
                        disabled={isConnecting || !request}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.connectBtnText}>Try again</Text>
                      </TouchableOpacity>
                    </>
                  ) : spotifyErrorKind === "expired" ? (
                    /* Token expired */
                    <>
                      <View style={styles.disconnectedIcon}>
                        <MaterialIcons name="lock-clock" size={28} color="rgba(255,255,255,0.25)" />
                      </View>
                      <Text style={styles.disconnectedTitle}>
                        Your Spotify session has expired.
                      </Text>
                      <Text style={styles.disconnectedSub}>
                        Sign in again to continue controlling music while you focus.
                      </Text>
                      <TouchableOpacity
                        style={[styles.connectBtn, isConnecting && { opacity: 0.6 }]}
                        onPress={connectSpotify}
                        disabled={isConnecting || !request}
                        activeOpacity={0.85}
                      >
                        {isConnecting ? (
                          <ActivityIndicator size="small" color="black" />
                        ) : (
                          <>
                            <MaterialIcons name="refresh" size={18} color="black" />
                            <Text style={styles.connectBtnText}>Reconnect Spotify</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </>
                  ) : spotifyErrorKind === "rateLimit" ? (
                    /* Rate limited */
                    <>
                      <View style={styles.disconnectedIcon}>
                        <MaterialIcons name="hourglass-empty" size={28} color="rgba(255,255,255,0.25)" />
                      </View>
                      <Text style={styles.disconnectedTitle}>Spotify is a bit busy.</Text>
                      <Text style={styles.disconnectedSub}>
                        Please wait a moment and try again.
                        Your Smart Focus tasks and focus tools are still available.
                      </Text>
                      <TouchableOpacity
                        style={styles.connectBtn}
                        onPress={() => {
                          setSpotifyErrorKind("none");
                          setSpotifyError(null);
                          setPollingPaused(false);
                        }}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.connectBtnText}>Try again</Text>
                      </TouchableOpacity>
                    </>
                  ) : spotifyErrorKind === "generic" && spotifyError ? (
                    /* Generic connection error */
                    <>
                      <View style={styles.disconnectedIcon}>
                        <MaterialIcons name="wifi-off" size={28} color="rgba(255,255,255,0.25)" />
                      </View>
                      <Text style={styles.disconnectedTitle}>
                        Spotify couldn’t be reached right now.
                      </Text>
                      <Text style={styles.disconnectedSub}>
                        Your Smart Focus tasks and focus tools are still available.
                      </Text>
                      <TouchableOpacity
                        style={styles.connectBtn}
                        onPress={() => {
                          setSpotifyError(null);
                          setSpotifyErrorKind("none");
                          setPollingPaused(false);
                        }}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.connectBtnText}>Try again</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    /* Normal disconnected state */
                    <>
                      <View style={styles.disconnectedIcon}>
                        <MaterialIcons name="music-off" size={32} color="rgba(255,255,255,0.2)" />
                      </View>
                      <Text style={styles.disconnectedTitle}>Connect Spotify</Text>
                      <Text style={styles.disconnectedSub}>
                        Link your Spotify account to control playback while you focus.
                      </Text>
                      <TouchableOpacity
                        style={[
                          styles.connectBtn,
                          (isConnecting || !request) && { opacity: 0.6 },
                        ]}
                        disabled={isConnecting || !request}
                        onPress={connectSpotify}
                        activeOpacity={0.85}
                      >
                        {isConnecting ? (
                          <>
                            <ActivityIndicator size="small" color="black" />
                            <Text style={styles.connectBtnText}>Connecting…</Text>
                          </>
                        ) : (
                          <>
                            <MaterialIcons name="link" size={18} color="black" />
                            <Text style={styles.connectBtnText}>
                              {request ? "Connect Spotify" : "Preparing…"}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              ) : (
                /* ── Connected state ── */
                <View style={styles.connectedBody}>

                  {/* Profile row */}
                  <View style={styles.profileRow}>
                    {profileImage ? (
                      <Image
                        source={{ uri: profileImage }}
                        style={styles.profileImage}
                        contentFit="cover"
                      />
                    ) : (
                      <View style={[styles.profileImage, styles.profileImagePlaceholder]}>
                        <MaterialIcons name="person" size={16} color="rgba(255,255,255,0.4)" />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.profileName} numberOfLines={1}>
                        {spotifyProfile?.display_name ?? "Spotify User"}
                      </Text>
                      <Text style={styles.profileLabel}>Spotify account</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.disconnectBtn}
                      onPress={disconnectSpotify}
                      activeOpacity={0.8}
                    >
                      <MaterialIcons name="link-off" size={14} color="rgba(255,255,255,0.6)" />
                      <Text style={styles.disconnectBtnText}>Disconnect</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Divider */}
                  <View style={styles.divider} />

                  {/* Now playing */}
                  {!track ? (
                    <View style={styles.nothingPlaying}>
                      <MaterialIcons name="music-note" size={28} color="rgba(255,255,255,0.15)" />
                      <Text style={styles.nothingText}>Nothing playing</Text>
                      <Text style={styles.nothingSub}>
                        Open Spotify on any device and start playing something.
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.nowPlayingBlock}>
                      {/* Album art + track info */}
                      <View style={styles.trackRow}>
                        {albumArt ? (
                          <Image
                            source={{ uri: albumArt }}
                            style={styles.albumArt}
                            contentFit="cover"
                          />
                        ) : (
                          <View style={[styles.albumArt, styles.albumArtPlaceholder]}>
                            <MaterialIcons name="album" size={24} color="rgba(255,255,255,0.2)" />
                          </View>
                        )}
                        <View style={styles.trackInfo}>
                          <Text style={styles.trackName} numberOfLines={1}>{trackName}</Text>
                          <Text style={styles.artistName} numberOfLines={1}>{artistName}</Text>
                          {albumName ? (
                            <Text style={styles.albumNameText} numberOfLines={1}>{albumName}</Text>
                          ) : null}
                        </View>
                      </View>

                      {/* Seek bar */}
                      {durationMs > 0 && !isSeeking ? (
                        <SeekBar
                          progressMs={progressMs}
                          durationMs={durationMs}
                          onSeek={seekTo}
                          accentColor={colors.spotifyGreen}
                        />
                      ) : durationMs > 0 ? (
                        <View style={seekStyles.wrapper}>
                          <Text style={[seekStyles.time, { color: "rgba(255,255,255,0.5)" }]}>
                            {formatMs(progressMs)}
                          </Text>
                          <View style={[seekStyles.track, { flex: 1 }]}>
                            <View
                              style={[
                                seekStyles.filled,
                                {
                                  width: `${(progressMs / durationMs) * 100}%` as any,
                                  backgroundColor: colors.spotifyGreen,
                                },
                              ]}
                            />
                          </View>
                          <Text style={[seekStyles.time, { color: "rgba(255,255,255,0.5)" }]}>
                            {formatMs(durationMs)}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  )}

                  {/* Error — shown inside connected view for transient errors */}
                  {spotifyError && spotifyErrorKind === "generic" ? (
                    <View style={styles.inlineErrorBlock}>
                      <MaterialIcons name="wifi-off" size={14} color="rgba(255,100,100,0.8)" />
                      <Text style={styles.inlineErrorText}>{spotifyError}</Text>
                    </View>
                  ) : null}

                  {/* Playback controls */}
                  <View style={styles.controls}>
                    <TouchableOpacity style={styles.controlBtn} onPress={previousSong} hitSlop={8}>
                      <MaterialIcons name="skip-previous" size={30} color="white" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.playBtn, { backgroundColor: colors.spotifyGreen }]}
                      onPress={async () => {
                        if (isPlaying) await pauseMusic();
                        else await playMusic();
                        await fetchNowPlaying();
                      }}
                      activeOpacity={0.8}
                    >
                      <MaterialIcons
                        name={isPlaying ? "pause" : "play-arrow"}
                        size={28}
                        color="black"
                      />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.controlBtn} onPress={nextSong} hitSlop={8}>
                      <MaterialIcons name="skip-next" size={30} color="white" />
                    </TouchableOpacity>
                  </View>

                  {/* View Queue */}
                  <TouchableOpacity style={styles.queueBtn} onPress={openQueue} activeOpacity={0.8}>
                    <MaterialIcons name="queue-music" size={16} color="rgba(255,255,255,0.7)" />
                    <Text style={styles.queueBtnText}>View Queue</Text>
                  </TouchableOpacity>

                </View>
              )}
            </>
          )}
        </View>
      </ScrollView>

      {/* ── Settings modal (unchanged) ── */}
      <Modal visible={isSettingsVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Timer Settings</Text>
            {(
              [
                { label: "Work", key: "work" },
                { label: "Break", key: "shortBreak" },
                { label: "Long Break", key: "longBreak" },
                { label: "Sessions", key: "sessionGoal" },
              ] as const
            ).map(({ label, key }) => (
              <View style={styles.settingRow} key={key}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>{label}</Text>
                <View style={styles.stepper}>
                  <TouchableOpacity
                    style={styles.stepBtn}
                    onPress={() =>
                      setSettings((prev) => ({ ...prev, [key]: prev[key] > 1 ? prev[key] - 1 : 1 }))
                    }
                  >
                    <Text style={styles.stepText}>−</Text>
                  </TouchableOpacity>
                  <Text style={[styles.stepValue, { color: colors.text }]}>{settings[key]}</Text>
                  <TouchableOpacity
                    style={styles.stepBtn}
                    onPress={() => setSettings((prev) => ({ ...prev, [key]: prev[key] + 1 }))}
                  >
                    <Text style={styles.stepText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
            <View style={styles.settingRow}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={[styles.settingLabel, { color: colors.text }]}>Long Breaks</Text>
                <TouchableOpacity
                  onPress={() =>
                    Alert.alert(
                      "Long Breaks",
                      "Long breaks help reduce mental fatigue after several focus sessions.\n\nExample:\n25m Work → 5m Break\nRepeated 4 times\nThen a 15m Long Break.",
                    )
                  }
                >
                  <MaterialIcons name="info-outline" size={18} color="dodgerblue" />
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={[
                  styles.toggleBtn,
                  { backgroundColor: settings.enableLongBreaks ? "#1DB954" : "crimson" },
                ]}
                onPress={() =>
                  setSettings((prev) => ({ ...prev, enableLongBreaks: !prev.enableLongBreaks }))
                }
              >
                <Text style={styles.buttonText}>{settings.enableLongBreaks ? "ON" : "OFF"}</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setIsSettingsVisible(false)}>
              <Text style={styles.buttonText}>Save & Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Queue modal (improved with artwork) ── */}
      <Modal
        visible={queueModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setQueueModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.queueModal, { backgroundColor: "#121212" }]}>
            {/* Header */}
            <View style={styles.queueModalHeader}>
              <Text style={styles.queueModalTitle}>Up Next</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                <TouchableOpacity
                  onPress={async () => { setQueueLoading(true); await loadQueue(); }}
                  hitSlop={10}
                  disabled={isSkipping}
                  style={{ opacity: isSkipping ? 0.4 : 1 }}
                >
                  <MaterialIcons name="refresh" size={20} color="#1DB954" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setQueueModalVisible(false)} hitSlop={10}>
                  <MaterialIcons name="close" size={22} color="rgba(255,255,255,0.5)" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Search */}
            <View style={styles.queueSearchWrap}>
              <MaterialIcons name="search" size={16} color="rgba(255,255,255,0.4)" />
              <TextInput
                placeholder="Search in queue…"
                placeholderTextColor="rgba(255,255,255,0.3)"
                value={queueSearch}
                onChangeText={setQueueSearch}
                style={styles.queueSearchInput}
              />
            </View>

            <Text style={styles.queueHint}>
              {isSkipping ? "⏩  Skipping to track…" : "Tap a song to jump to it"}
            </Text>

            {queueLoading ? (
              <ActivityIndicator color="#1DB954" style={{ marginTop: 40 }} />
            ) : queueError ? (
              <View style={styles.queueEmpty}>
                <MaterialIcons name="wifi-off" size={32} color="rgba(255,255,255,0.1)" />
                <Text style={styles.queueEmptyText}>{queueError}</Text>
                <TouchableOpacity
                  onPress={async () => { setQueueError(null); await loadQueue(); }}
                  style={styles.queueRetryBtn}
                >
                  <Text style={styles.queueRetryText}>Try again</Text>
                </TouchableOpacity>
              </View>
            ) : filteredQueue.length === 0 ? (
              <View style={styles.queueEmpty}>
                <MaterialIcons name="queue-music" size={36} color="rgba(255,255,255,0.1)" />
                <Text style={styles.queueEmptyText}>
                  {queueSearch.trim() ? "No songs match your search" : "Your queue is empty"}
                </Text>
              </View>
            ) : (
              <FlatList
                data={filteredQueue}
                keyExtractor={(item, i) => (item?.uri ?? "") + String(i)}
                contentContainerStyle={{ paddingBottom: 20 }}
                ItemSeparatorComponent={() => <View style={styles.queueSep} />}
                renderItem={({ item, index }) => {
                  const isCurrentlyPlaying = nowPlayingUri === item.uri;
                  const art = item.album?.images?.[0]?.url ?? null;
                  return (
                    <TouchableOpacity
                      style={[
                        styles.queueItem,
                        isCurrentlyPlaying && styles.queueItemActive,
                        isSkipping && { opacity: 0.45 },
                      ]}
                      onPress={() => playQueueTrack(item)}
                      activeOpacity={0.7}
                      disabled={isSkipping}
                    >
                      {/* Artwork / index */}
                      <View style={styles.queueArtWrap}>
                        {art ? (
                          <Image source={{ uri: art }} style={styles.queueArt} contentFit="cover" />
                        ) : (
                          <View style={[styles.queueArt, styles.queueArtPlaceholder]}>
                            <MaterialIcons name="music-note" size={14} color="rgba(255,255,255,0.3)" />
                          </View>
                        )}
                        {isCurrentlyPlaying && (
                          <View style={styles.playingOverlay}>
                            <MaterialIcons name="graphic-eq" size={14} color="#1DB954" />
                          </View>
                        )}
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.queueItemTitle,
                            isCurrentlyPlaying && { color: "#1DB954" },
                          ]}
                          numberOfLines={1}
                        >
                          {item.name}
                        </Text>
                        <Text style={styles.queueItemSub} numberOfLines={1}>
                          {item.artists?.map((a) => a.name).join(", ")}
                          {item.album?.name ? ` · ${item.album.name}` : ""}
                        </Text>
                      </View>

                      {!isCurrentlyPlaying && (
                        <MaterialIcons name="play-arrow" size={18} color="rgba(255,255,255,0.3)" />
                      )}
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // Layout
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, flexGrow: 1 },
  settingsBtn: { position: "absolute", right: 20, zIndex: 10 },

  // Timer
  timerSection: { alignItems: "center", marginBottom: 28 },
  modeLabel: { fontSize: 13, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 6 },
  sessionRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 },
  sessionText: { fontSize: 14 },
  task: { fontSize: 15, fontWeight: "500", marginBottom: 12, textAlign: "center", opacity: 0.85 },
  timer: { fontSize: 72, fontWeight: "700", fontVariant: ["tabular-nums"], marginBottom: 24, letterSpacing: 2 },
  row: { flexDirection: "row", gap: 12 },
  button: { paddingVertical: 14, paddingHorizontal: 24, borderRadius: 12, minWidth: 120, alignItems: "center" },
  primaryBtn: { backgroundColor: "royalblue" },
  resetBtn: { backgroundColor: "crimson" },
  endTaskBtn: { backgroundColor: "#c0392b", paddingVertical: 14, paddingHorizontal: 32, borderRadius: 12, marginTop: 14, alignSelf: "stretch", alignItems: "center" },
  buttonText: { color: "white", fontWeight: "600", fontSize: 15 },

  // Spotify card shell
  spotifyCard: { borderRadius: 16, overflow: "hidden" },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 14, paddingHorizontal: 16 },
  cardHeaderLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardHeaderTitle: { color: "white", fontSize: 15, fontWeight: "700" },
  spotifyDot: { width: 8, height: 8, borderRadius: 4 },
  connectedPill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  connectedDot: { width: 6, height: 6, borderRadius: 3 },
  connectedLabel: { fontSize: 11, fontWeight: "700" },

  // Disconnected
  disconnectedBody: { alignItems: "center", paddingHorizontal: 20, paddingBottom: 24, paddingTop: 8, gap: 10 },
  disconnectedIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: "rgba(255,255,255,0.05)", justifyContent: "center", alignItems: "center", marginBottom: 4 },
  disconnectedTitle: { color: "white", fontSize: 16, fontWeight: "700" },
  disconnectedSub: { color: "rgba(255,255,255,0.45)", fontSize: 13, textAlign: "center", lineHeight: 18 },
  connectBtn: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#1DB954", paddingVertical: 12, paddingHorizontal: 24, borderRadius: 30, marginTop: 6 },
  connectBtnText: { color: "black", fontWeight: "700", fontSize: 14 },

  // Connected
  connectedBody: { paddingHorizontal: 16, paddingBottom: 20, gap: 14 },
  profileRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  profileImage: { width: 36, height: 36, borderRadius: 18 },
  profileImagePlaceholder: { backgroundColor: "rgba(255,255,255,0.08)", justifyContent: "center", alignItems: "center" },
  profileName: { color: "white", fontSize: 13, fontWeight: "600" },
  profileLabel: { color: "rgba(255,255,255,0.4)", fontSize: 11, marginTop: 1 },
  disconnectBtn: { flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)" },
  disconnectBtnText: { color: "rgba(255,255,255,0.6)", fontSize: 12, fontWeight: "600" },
  divider: { height: 1, backgroundColor: "rgba(255,255,255,0.07)" },
  // In-card error (transient, inside connected view)
  inlineErrorBlock: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, backgroundColor: "rgba(255,80,80,0.08)" },
  inlineErrorText: { color: "rgba(255,130,130,0.9)", fontSize: 12, flex: 1 },
  // "Continue without Spotify" button (used for forbidden state)
  continueBtn: { paddingVertical: 12, paddingHorizontal: 24, borderRadius: 30, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", alignItems: "center", marginTop: 4 },
  continueBtnText: { color: "rgba(255,255,255,0.75)", fontWeight: "600", fontSize: 14 },
  // Queue retry
  queueRetryBtn: { marginTop: 8, paddingVertical: 8, paddingHorizontal: 20, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  queueRetryText: { color: "rgba(255,255,255,0.6)", fontSize: 13, fontWeight: "600" },
  // Now playing
  nothingPlaying: { alignItems: "center", paddingVertical: 20, gap: 6 },
  nothingText: { color: "rgba(255,255,255,0.4)", fontSize: 14, fontWeight: "600" },
  nothingSub: { color: "rgba(255,255,255,0.25)", fontSize: 12, textAlign: "center" },
  nowPlayingBlock: { gap: 12 },
  trackRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  albumArt: { width: 52, height: 52, borderRadius: 6 },
  albumArtPlaceholder: { backgroundColor: "rgba(255,255,255,0.06)", justifyContent: "center", alignItems: "center" },
  trackInfo: { flex: 1 },
  trackName: { color: "white", fontSize: 14, fontWeight: "700" },
  artistName: { color: "rgba(255,255,255,0.6)", fontSize: 12, marginTop: 2 },
  albumNameText: { color: "rgba(255,255,255,0.35)", fontSize: 11, marginTop: 2 },
  errorText: { color: "#ff6b6b", fontSize: 12, textAlign: "center" },

  // Controls
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 24 },
  controlBtn: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
  playBtn: { width: 52, height: 52, borderRadius: 26, justifyContent: "center", alignItems: "center" },

  // Queue trigger
  queueBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  queueBtnText: { color: "rgba(255,255,255,0.7)", fontSize: 13, fontWeight: "600" },

  // Settings modal
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", alignItems: "center" },
  modalContent: { width: "85%", padding: 24, borderRadius: 20 },
  modalTitle: { fontSize: 20, fontWeight: "700", marginBottom: 20, textAlign: "center" },
  settingRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  settingLabel: { fontSize: 15 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 12 },
  stepBtn: { backgroundColor: "#333", width: 32, height: 32, borderRadius: 8, justifyContent: "center", alignItems: "center" },
  stepText: { color: "white", fontSize: 18, fontWeight: "700" },
  stepValue: { fontSize: 16, minWidth: 28, textAlign: "center" },
  toggleBtn: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8 },
  closeBtn: { backgroundColor: "royalblue", paddingVertical: 14, borderRadius: 12, alignItems: "center", marginTop: 8 },

  // Queue modal
  queueModal: { width: "92%", maxHeight: "82%", borderRadius: 20, padding: 16 },
  queueModalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  queueModalTitle: { color: "white", fontSize: 17, fontWeight: "700" },
  queueSearchWrap: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "rgba(255,255,255,0.07)", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 8 },
  queueSearchInput: { flex: 1, color: "white", fontSize: 13 },
  queueHint: { color: "rgba(255,255,255,0.3)", fontSize: 11, textAlign: "center", marginBottom: 10 },
  queueEmpty: { alignItems: "center", paddingVertical: 40, gap: 10 },
  queueEmptyText: { color: "rgba(255,255,255,0.35)", fontSize: 14 },
  queueItem: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 8 },
  queueItemActive: { backgroundColor: "rgba(29,185,84,0.08)" },
  queueArtWrap: { position: "relative" },
  queueArt: { width: 42, height: 42, borderRadius: 6 },
  queueArtPlaceholder: { backgroundColor: "rgba(255,255,255,0.06)", justifyContent: "center", alignItems: "center" },
  playingOverlay: { position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.4)", borderRadius: 6, justifyContent: "center", alignItems: "center" },
  queueItemTitle: { color: "white", fontSize: 14, fontWeight: "600" },
  queueItemSub: { color: "rgba(255,255,255,0.45)", fontSize: 11, marginTop: 2 },
  queueSep: { height: 1, backgroundColor: "rgba(255,255,255,0.05)", marginVertical: 2 },
});
