// ── Google Drive sync hook ────────────────────────────────────
// Kept to import an old Drive snapshot (cloud sync is the live channel). Like
// useCloudSync, every push is preceded by a pull and merge, so a stale tab
// cannot overwrite newer progress.
import { useState, useEffect, useCallback } from "react";
import * as drive from "../driveSync";

export function useDriveSync(progressRef, replaceProgress, progressLoaded) {
  const [driveStatus, setDriveStatus] = useState({ connected: false, busy: false, lastSync: null, error: null });

  // Google Identity Services has to be loaded before the Connect button is
  // tapped (iOS allows the popup only without awaits in the click), but it is
  // fetched only when Drive is in use or the Backup panel is opened.
  const preloadGis = useCallback(() => drive.preloadGis().catch(() => { }), []);

  const syncDrive = useCallback(async () => {
    setDriveStatus((s) => ({ ...s, busy: true, error: null }));
    try {
      const remote = await drive.pullProgress({ interactive: false });
      if (remote) await replaceProgress(drive.mergeProgress(progressRef.current, remote));
      if (Object.keys(progressRef.current).length) await drive.pushProgress(progressRef.current, { interactive: false });
      setDriveStatus({ connected: true, busy: false, lastSync: Date.now(), error: null });
      return true;
    } catch (e) {
      setDriveStatus((s) => ({ ...s, busy: false, connected: /reconnect/.test(e.message) ? false : s.connected, error: e.message }));
      return false;
    }
  }, [progressRef, replaceProgress]);

  useEffect(() => {
    if (!progressLoaded) return;
    drive.isConnected().then((connected) => {
      setDriveStatus((s) => ({ ...s, connected }));
      if (connected) { preloadGis(); syncDrive(); }
    });
  }, [progressLoaded, preloadGis, syncDrive]);

  useEffect(() => {
    if (!driveStatus.connected) return;
    const onVisibility = () => { if (document.visibilityState === "hidden") syncDrive(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [driveStatus.connected, syncDrive]);

  return { driveStatus, setDriveStatus, preloadGis, syncDrive };
}
