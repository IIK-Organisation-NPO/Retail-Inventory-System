// src/utils/useOnlineStatus.js
// "Online" means the browser has a network AND our server answers.
import { useEffect, useState } from "react";
import { syncOfflineData } from "../services/syncService";

const SERVER_URL = "http://localhost:5000/api/health";

export default function useOnlineStatus() {
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    let active = true;

    const check = async () => {
      let ok = navigator.onLine;
      if (ok) {
        try {
          // Any answer means the server is reachable
          await fetch(SERVER_URL, { cache: "no-store", signal: AbortSignal.timeout(5000) });
        } catch {
          ok = false;
        }
      }
      if (!active) return;
      setOnline(ok);
      if (ok) syncOfflineData(); // send any waiting sales
    };

    check();
    const timer = setInterval(check, 10000); // check every 10 seconds
    window.addEventListener("online", check);
    window.addEventListener("offline", check);

    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, []);

  return online;
}