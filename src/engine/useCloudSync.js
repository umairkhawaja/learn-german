// ── Cloud auto-sync hook ──────────────────────────────────────
// Primary sync channel: a Cloudflare Worker + KV store reached with a baked-in
// key (see ../cloudSync). No login, and it survives IndexedDB eviction.
//
// Every sync is pull → merge → save → push. Pushing without pulling first lost
// progress in two ways: a second device left open overwrote the store with its
// older copy when it was next hidden, and a launch with evicted storage and no
// connection pushed an empty map over the only good copy as soon as the
// network returned.
//
// It runs once local progress is loaded, when the app is hidden, when it comes
// back into view or online after a while, and by hand from Stats. Only the
// page-unload push skips the pull (there is no time for one), and only when a
// full sync has already succeeded in this session.
import { useState, useEffect, useRef, useCallback } from "react";
import * as cloud from "../cloudSync";

const STALE_MS = 60_000;

export function useCloudSync(progressRef, replaceProgress, progressLoaded) {
  const loaded = useRef(progressLoaded);
  loaded.current = progressLoaded;
  const running = useRef(null);
  const last = useRef(0);
  const [cloudStatus, setCloudStatus] = useState({
    configured: cloud.isConfigured(), busy: false, lastSync: null, error: null,
  });

  const syncNow = useCallback(() => {
    if (!cloud.isConfigured() || !loaded.current) return Promise.resolve(false);
    if (running.current) return running.current;
    running.current = (async () => {
      setCloudStatus((s) => ({ ...s, busy: true }));
      try {
        const remote = await cloud.pullProgress();
        // Read local progress after the pull: answers given meanwhile count.
        if (remote) await replaceProgress(cloud.mergeProgress(progressRef.current, remote));
        if (Object.keys(progressRef.current).length) await cloud.pushProgress(progressRef.current);
        last.current = Date.now();
        setCloudStatus((s) => ({ ...s, busy: false, lastSync: last.current, error: null }));
        return true;
      } catch (e) {
        setCloudStatus((s) => ({ ...s, busy: false, error: e.message }));
        return false;
      } finally {
        running.current = null;
      }
    })();
    return running.current;
  }, [progressRef, replaceProgress]);

  // "Reset all progress" has to reach the store too, or the next launch merges
  // everything straight back in.
  const clearCloud = useCallback(async () => {
    if (!cloud.isConfigured()) return;
    if (running.current) await running.current;
    await cloud.pushProgress({});
  }, []);

  useEffect(() => { if (progressLoaded) syncNow(); }, [progressLoaded, syncNow]);

  useEffect(() => {
    const stale = () => Date.now() - last.current > STALE_MS;
    const onVisibility = () => { if (document.visibilityState === "hidden" || stale()) syncNow(); };
    const onOnline = () => { if (stale()) syncNow(); };
    // pagehide, not beforeunload: iOS never fires the latter.
    const onPageHide = () => {
      if (last.current && Object.keys(progressRef.current).length)
        cloud.pushProgress(progressRef.current, { keepalive: true }).catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [syncNow, progressRef]);

  return { cloudStatus, setCloudStatus, syncNow, clearCloud };
}
