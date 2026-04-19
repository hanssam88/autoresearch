import { useEffect, useState } from "react";
import { Live } from "./pages/Live";
import { History } from "./pages/History";

type Route = "live" | "history";

function parseRoute(): Route {
  const h = window.location.hash.replace(/^#/, "");
  return h === "history" ? "history" : "live";
}

export default function App() {
  const [route, setRoute] = useState<Route>(parseRoute);

  useEffect(() => {
    const onHash = () => setRoute(parseRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <nav className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-sm">
        <span className="font-semibold tracking-tight">Smooth</span>
        <div className="flex gap-3">
          <a
            href="#live"
            className={route === "live" ? "text-white" : "text-slate-400"}
          >
            미팅
          </a>
          <a
            href="#history"
            className={route === "history" ? "text-white" : "text-slate-400"}
          >
            히스토리
          </a>
        </div>
      </nav>
      <main className="flex-1 overflow-hidden">
        {route === "live" ? <Live /> : <History />}
      </main>
    </div>
  );
}
