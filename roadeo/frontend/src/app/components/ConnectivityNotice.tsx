import { CheckCircle2, CloudOff } from "lucide-react";
import { useOnlineStatus } from "../hooks/useOnlineStatus";

export function ConnectivityNotice() {
  const { isOnline, hasJustReconnected } = useOnlineStatus();

  if (isOnline && !hasJustReconnected) {
    return null;
  }

  const isRecovered = isOnline && hasJustReconnected;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-24 left-1/2 z-[120] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 sm:bottom-6 sm:left-auto sm:right-6 sm:w-full sm:translate-x-0"
      role="status"
    >
      <div
        className={`rounded-[1.6rem] border px-4 py-3 shadow-[0_18px_38px_rgba(18,20,23,0.16)] backdrop-blur-xl ${
          isRecovered
            ? "border-emerald-400/40 bg-emerald-50/95 text-emerald-900"
            : "border-[#D85C2F]/28 bg-[#121417]/94 text-[#F4EFE8]"
        }`}
      >
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
              isRecovered ? "bg-emerald-100 text-emerald-700" : "bg-white/10 text-[#FFB591]"
            }`}
          >
            {isRecovered ? <CheckCircle2 className="size-4.5" /> : <CloudOff className="size-4.5" />}
          </span>
          <div>
            <p className="text-sm font-semibold">
              {isRecovered ? "Back online" : "Offline mode active"}
            </p>
            <p className={`mt-1 text-xs ${isRecovered ? "text-emerald-800/80" : "text-[#F4EFE8]/72"}`}>
              {isRecovered
                ? "Your session stays recognized and supported drafts are ready to continue."
                : "Your account stays remembered, and supported drafts keep saving on this device."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
