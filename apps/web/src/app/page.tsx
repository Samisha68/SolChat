'use client';

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
  const router = useRouter();
  const [name, setName] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("solmate:name");
      if (saved) setName(saved);
    } catch {}
  }, []);

  const startChat = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      localStorage.setItem("solmate:name", trimmed);
    } catch {}
    router.push("/chat");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-6">
      <div className="w-full max-w-md rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-neutral-900 shadow-sm p-6">
        <h1 className="text-2xl font-semibold tracking-tight mb-2">SolMate</h1>
        <p className="text-sm text-gray-600 dark:text-gray-300 mb-6">Random onchain video chat. Enter a name to begin.</p>
        <form onSubmit={startChat} className="space-y-4">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter a name"
            className="w-full rounded-lg border border-gray-300 dark:border-white/20 bg-white dark:bg-neutral-800 text-foreground px-3 py-2 focus:outline-none focus:ring-2 focus:ring-black/10 dark:focus:ring-white/20"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-black text-white py-2.5 font-medium hover:bg-black/90 disabled:opacity-50"
            disabled={!name.trim()}
          >
            Start Chat
          </button>
        </form>
      </div>
    </div>
  );
}
