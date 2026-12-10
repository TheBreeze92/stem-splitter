"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { STEM_NAMES, StemName } from "./types";
import { PerformanceRecorder, startRecorder } from "./performanceRecorder";

interface MixGraph {
  ctx: AudioContext;
  out: GainNode;
  gains: Record<StemName, GainNode>;
  sources: WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>;
}

// Four <audio> elements, one shared transport. Play/pause/seek act on all
// four together so they stay in sync. `selected` is the set of stems the
// user has isolated: empty means the full mix plays, one or more means only
// those play, muting rather than stopping the rest so nothing loses sync.
export function useSyncedPlayback() {
  const refs = useRef<Partial<Record<StemName, HTMLAudioElement>>>({});
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [selected, setSelected] = useState<Set<StemName>>(new Set());
  const [volumes, setVolumes] = useState<Record<StemName, number>>({
    vocals: 1,
    drums: 1,
    bass: 1,
    melody: 1,
  });

  const [recording, setRecording] = useState(false);
  const [recordedSeconds, setRecordedSeconds] = useState(0);
  const graphRef = useRef<MixGraph | null>(null);
  const recorderRef = useRef<PerformanceRecorder | null>(null);
  const startingRef = useRef(false);
  const mixRef = useRef({ volumes, selected });

  const leaderName: StemName = "vocals";
  const leaderCleanupRef = useRef<(() => void) | null>(null);

  // The device shell mounts once for the whole app lifetime, long before any
  // <audio> element exists (those only appear once a track finishes). A
  // mount-time effect would miss them, so the leader's listeners attach
  // directly when its ref actually shows up, and detach when it goes away.
  const attachLeader = useCallback((el: HTMLAudioElement) => {
    const onTime = () => setCurrentTime(el.currentTime);
    const onMeta = () => setDuration(el.duration || 0);
    const onEnded = () => {
      setIsPlaying(false);
      STEM_NAMES.forEach((n) => refs.current[n]?.pause());
    };
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("ended", onEnded);
    if (el.readyState >= 1) onMeta();
    return () => {
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("ended", onEnded);
    };
  }, []);

  // One cached callback per stem name, so the <audio ref={...}> identity is
  // stable across re-renders. Returning a fresh closure per call here would
  // make React tear down and re-fire the ref on every render (this hook's
  // own state updates included), which looked like the leader element
  // unmounting every ~250ms and reset playback state mid-playback.
  const registerCallbacksRef = useRef<Partial<Record<StemName, (el: HTMLAudioElement | null) => void>>>({});

  const registerRef = useCallback(
    (name: StemName) => {
      const cached = registerCallbacksRef.current[name];
      if (cached) return cached;

      const callback = (el: HTMLAudioElement | null) => {
        if (el) {
          refs.current[name] = el;
          if (name === leaderName) {
            leaderCleanupRef.current?.();
            leaderCleanupRef.current = attachLeader(el);
          }
        } else {
          delete refs.current[name];
          if (name === leaderName) {
            leaderCleanupRef.current?.();
            leaderCleanupRef.current = null;
            setCurrentTime(0);
            setDuration(0);
            setIsPlaying(false);
            setSelected(new Set());
            // The track went away mid-take: drop the take rather than save half of it.
            recorderRef.current?.stop();
            recorderRef.current = null;
            setRecording(false);
            setRecordedSeconds(0);
          }
        }
      };
      registerCallbacksRef.current[name] = callback;
      return callback;
    },
    [attachLeader]
  );

  // Volume + selection mute live on per-stem gain nodes, so the recorder
  // hears exactly what the speakers play.
  const applyMix = useCallback(() => {
    const graph = graphRef.current;
    if (!graph) return;
    const { volumes, selected } = mixRef.current;
    STEM_NAMES.forEach((name) => {
      graph.gains[name].gain.value = selected.size > 0 && !selected.has(name) ? 0 : volumes[name];
    });
  }, []);

  useEffect(() => {
    mixRef.current = { volumes, selected };
    applyMix();
  }, [volumes, selected, applyMix]);

  // Built on the first click (browsers only start audio after one) and
  // re-run each time so stems from a newly split track get wired in too.
  const ensureGraph = useCallback((): MixGraph => {
    const graph =
      graphRef.current ??
      (graphRef.current = (() => {
        const ctx = new AudioContext();
        const out = ctx.createGain();
        out.connect(ctx.destination);
        const gains = Object.fromEntries(
          STEM_NAMES.map((name) => {
            const gain = ctx.createGain();
            gain.connect(out);
            return [name, gain];
          })
        ) as Record<StemName, GainNode>;
        return { ctx, out, gains, sources: new WeakMap() };
      })());
    STEM_NAMES.forEach((name) => {
      const el = refs.current[name];
      if (!el || graph.sources.has(el)) return;
      const source = graph.ctx.createMediaElementSource(el);
      source.connect(graph.gains[name]);
      graph.sources.set(el, source);
    });
    applyMix();
    graph.ctx.resume().catch(() => {});
    return graph;
  }, [applyMix]);

  // The tape only runs while the song plays; pausing pauses the take.
  useEffect(() => {
    recorderRef.current?.setRunning(isPlaying);
  }, [isPlaying, recording]);

  // First call arms the recorder, second call stops it and returns the WAV.
  const toggleRecord = useCallback(async (): Promise<Blob | null> => {
    const recorder = recorderRef.current;
    if (recorder) {
      recorderRef.current = null;
      setRecording(false);
      setRecordedSeconds(0);
      return recorder.stop();
    }
    if (startingRef.current) return null;
    startingRef.current = true;
    try {
      const graph = ensureGraph();
      setRecordedSeconds(0);
      recorderRef.current = await startRecorder(graph.ctx, graph.out, setRecordedSeconds);
      setRecording(true);
    } finally {
      startingRef.current = false;
    }
    return null;
  }, [ensureGraph]);

  const togglePlay = useCallback(() => {
    const willPlay = !isPlaying;
    if (willPlay) ensureGraph();
    STEM_NAMES.forEach((name) => {
      const el = refs.current[name];
      if (!el) return;
      if (willPlay) el.play().catch(() => {});
      else el.pause();
    });
    setIsPlaying(willPlay);
  }, [isPlaying, ensureGraph]);

  const seek = useCallback((t: number) => {
    STEM_NAMES.forEach((name) => {
      const el = refs.current[name];
      if (el) el.currentTime = t;
    });
    setCurrentTime(t);
  }, []);

  const setVolume = useCallback((name: StemName, v: number) => {
    setVolumes((prev) => ({ ...prev, [name]: v }));
  }, []);

  const toggleStem = useCallback((name: StemName) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }, []);

  return useMemo(
    () => ({
      registerRef,
      isPlaying,
      togglePlay,
      currentTime,
      duration,
      seek,
      volumes,
      setVolume,
      selected,
      toggleStem,
      recording,
      recordedSeconds,
      toggleRecord,
    }),
    [
      registerRef,
      isPlaying,
      togglePlay,
      currentTime,
      duration,
      seek,
      volumes,
      setVolume,
      selected,
      toggleStem,
      recording,
      recordedSeconds,
      toggleRecord,
    ]
  );
}
