import { useEffect, useState } from "react";

const RECONNECTED_NOTICE_MS = 2600;

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [hasJustReconnected, setHasJustReconnected] = useState(false);

  useEffect(() => {
    let reconnectTimer: number | undefined;

    const handleOnline = () => {
      setIsOnline(true);
      setHasJustReconnected(true);
      window.clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => {
        setHasJustReconnected(false);
      }, RECONNECTED_NOTICE_MS);
    };

    const handleOffline = () => {
      window.clearTimeout(reconnectTimer);
      setHasJustReconnected(false);
      setIsOnline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.clearTimeout(reconnectTimer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return { isOnline, hasJustReconnected };
}
