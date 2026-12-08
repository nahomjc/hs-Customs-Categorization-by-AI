"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { UserAvatar, type UserMenuUser } from "@/components/auth/UserMenu";

type PanelRect = { x: number; y: number; width: number; height: number };

const PANEL_MIN_W = 300;
const PANEL_MIN_H = 380;
const PANEL_DEFAULT_W = 384;
const PANEL_DEFAULT_H = 520;
const PANEL_MARGIN = 12;
const PANEL_FAB_OFFSET = 88;

function clampPanel(rect: PanelRect): PanelRect {
  if (typeof window === "undefined") return rect;
  const maxW = Math.max(PANEL_MIN_W, window.innerWidth - PANEL_MARGIN * 2);
  const maxH = Math.max(PANEL_MIN_H, window.innerHeight - PANEL_MARGIN * 2);
  const width = Math.max(PANEL_MIN_W, Math.min(rect.width, maxW));
  const height = Math.max(PANEL_MIN_H, Math.min(rect.height, maxH));
  const x = Math.max(
    PANEL_MARGIN,
    Math.min(rect.x, window.innerWidth - width - PANEL_MARGIN),
  );
  const y = Math.max(
    PANEL_MARGIN,
    Math.min(rect.y, window.innerHeight - height - PANEL_MARGIN),
  );
  return { x, y, width, height };
}

function defaultPanelRect(): PanelRect {
  if (typeof window === "undefined") {
    return { x: 0, y: 0, width: PANEL_DEFAULT_W, height: PANEL_DEFAULT_H };
  }
  const width = Math.min(PANEL_DEFAULT_W, window.innerWidth - PANEL_MARGIN * 2);
  const height = Math.min(
    PANEL_DEFAULT_H,
    window.innerHeight - PANEL_FAB_OFFSET - PANEL_MARGIN,
  );
  return clampPanel({
    width,
    height,
    x: window.innerWidth - width - PANEL_MARGIN,
    y: window.innerHeight - height - PANEL_FAB_OFFSET,
  });
}

function maximizedPanelRect(): PanelRect {
  if (typeof window === "undefined") {
    return { x: PANEL_MARGIN, y: PANEL_MARGIN, width: 800, height: 600 };
  }
  const margin = window.innerWidth >= 768 ? 32 : 16;
  return {
    x: margin,
    y: margin,
    width: window.innerWidth - margin * 2,
    height: window.innerHeight - margin * 2,
  };
}

type Message = { id: string; role: "user" | "assistant"; content: string };

function newMessage(role: Message["role"], content: string): Message {
  return { id: crypto.randomUUID(), role, content };
}

const DEFAULT_SUGGESTIONS = [
  "How do I upload a packing list?",
  "What does each document status mean?",
  "How does HS code grouping work?",
];

const IMPORT_CASE_SUGGESTIONS = [
  "What should I do on this step?",
  "What is blocking me from continuing?",
  "Explain the import case workflow steps",
];

const IMPORT_CASE_HINT_STORAGE_KEY =
  "impact-assistant-import-case-hint-dismissed";

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
      aria-label={label}
    >
      {children}
    </button>
  );
}

function AssistantMark() {
  return (
    <div
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white"
      aria-hidden
    >
      <svg
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        viewBox="0 0 24 24"
      >
        <title>Assistant</title>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 3v1.5M8.25 7.5h7.5a2.25 2.25 0 012.25 2.25v5.25a2.25 2.25 0 01-2.25 2.25h-7.5a2.25 2.25 0 01-2.25-2.25V9.75a2.25 2.25 0 012.25-2.25z"
        />
        <path strokeLinecap="round" d="M9 11.25h.01M15 11.25h.01" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 15h4.5M6 12H4.5v4.5H6M18 12h1.5v4.5H18" />
      </svg>
    </div>
  );
}

function ThinkingDots() {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-pulse"
          style={{ animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </span>
  );
}

export function DashboardAssistantChat({ user }: { user: UserMenuUser }) {
  const userLabel = user.name?.trim() || user.email;
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const onImportCase =
    /^\/dashboard\/import-cases\/[^/]+$/.test(pathname ?? "") &&
    !pathname?.includes("/new");
  const wizardStepId = searchParams.get("step");
  const suggestions = onImportCase ? IMPORT_CASE_SUGGESTIONS : DEFAULT_SUGGESTIONS;
  const [open, setOpen] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [panelRect, setPanelRect] = useState<PanelRect | null>(null);
  const beforeMaximizeRef = useRef<PanelRect | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showStepHint, setShowStepHint] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const hiddenOnDocumentDetail = /^\/dashboard\/documents\/[^/]+$/.test(
    pathname ?? "",
  );

  useEffect(() => {
    if (messages.length === 0 && !loading) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, loading]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const dismissStepHint = () => {
    setShowStepHint(false);
    try {
      localStorage.setItem(IMPORT_CASE_HINT_STORAGE_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (!onImportCase) {
      setShowStepHint(false);
      return;
    }

    let dismissed = false;
    try {
      dismissed = localStorage.getItem(IMPORT_CASE_HINT_STORAGE_KEY) === "1";
    } catch {
      dismissed = false;
    }

    setShowStepHint(!dismissed);
  }, [onImportCase, pathname]);

  if (hiddenOnDocumentDetail) {
    return null;
  }

  const send = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;
    setInput("");
    setMessages((m) => [...m, newMessage("user", text)]);
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/dashboard/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: messages,
          page: {
            pathname: pathname ?? "",
            wizardStepId,
          },
        }),
      });
      const data = (await res.json()) as { content?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to get response");
      }
      setMessages((m) => [...m, newMessage("assistant", data.content ?? "")]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      setError(msg);
      setMessages((m) => [
        ...m,
        newMessage(
          "assistant",
          "Sorry, I couldn't answer that. Check that OPENROUTER_API_KEY is set and try again.",
        ),
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const ensurePanelRect = useCallback(() => {
    setPanelRect((current) => current ?? defaultPanelRect());
  }, []);

  const openAssistant = () => {
    dismissStepHint();
    ensurePanelRect();
    setOpen(true);
  };

  const closeAssistant = () => {
    setOpen(false);
    setMaximized(false);
  };

  const toggleAssistant = () => {
    if (open) {
      closeAssistant();
      return;
    }
    dismissStepHint();
    ensurePanelRect();
    setOpen(true);
  };

  const toggleMaximize = () => {
    if (maximized) {
      setPanelRect(beforeMaximizeRef.current ?? defaultPanelRect());
      setMaximized(false);
      return;
    }
    setPanelRect((current) => {
      if (current) beforeMaximizeRef.current = current;
      return maximizedPanelRect();
    });
    setMaximized(true);
  };

  const startPanelDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (maximized) return;
    if ((event.target as HTMLElement).closest("button")) return;
    if (event.button !== 0) return;
    event.preventDefault();
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = panelRect;
    if (!origin) return;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      ev.preventDefault();
      setPanelRect(
        clampPanel({
          ...origin,
          x: origin.x + (ev.clientX - startX),
          y: origin.y + (ev.clientY - startY),
        }),
      );
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("blur", cleanup);
      document.body.style.removeProperty("user-select");
      document.body.style.removeProperty("cursor");
    };

    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("blur", cleanup);
  };

  const startPanelResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (maximized) return;
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = panelRect;
    if (!origin) return;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      ev.preventDefault();
      setPanelRect(
        clampPanel({
          ...origin,
          width: origin.width + (ev.clientX - startX),
          height: origin.height + (ev.clientY - startY),
        }),
      );
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("blur", cleanup);
      document.body.style.removeProperty("user-select");
      document.body.style.removeProperty("cursor");
    };

    document.body.style.userSelect = "none";
    document.body.style.cursor = "nwse-resize";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("blur", cleanup);
  };

  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      setPanelRect((current) => {
        if (!current) return current;
        return maximized ? maximizedPanelRect() : clampPanel(current);
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open, maximized]);

  const contextLine = onImportCase
    ? "Step-aware · this import case"
    : "Uploads · HS codes · workflow";

  return (
    <>
      <div className="dashboard-assistant-fab-wrap">
        {showStepHint && onImportCase && !open && (
          <div
            className="dashboard-assistant-hint"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-start gap-3">
              <div
                className="shrink-0 w-9 h-9 rounded-xl bg-[#007bff]/10 text-[#007bff] flex items-center justify-center"
                aria-hidden="true"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-gray-900 leading-snug">
                  Ask AI about this step
                </p>
                <p className="mt-1 text-xs text-gray-600 leading-relaxed">
                  The assistant sees your current wizard tab and case progress.
                  Ask for guidance, blockers, or what to do next on any step.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={openAssistant}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#007bff] text-white hover:bg-[#0069d9] transition-colors"
                  >
                    Open assistant
                  </button>
                  <button
                    type="button"
                    onClick={dismissStepHint}
                    className="text-xs font-medium px-3 py-1.5 rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                  >
                    Got it
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={toggleAssistant}
          className={`dashboard-assistant-fab ${open ? "dashboard-assistant-fab--open" : ""}`}
          aria-expanded={open}
          aria-label={open ? "Close assistant" : "Open AI assistant"}
        >
          <svg
            className="w-5 h-5 shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
            />
          </svg>
          <span>{open ? "Close" : "AI Assistant"}</span>
        </button>
      </div>

      {open && panelRect ? (
        <div
          className={`dashboard-assistant-panel ${
            maximized ? "dashboard-assistant-panel--maximized" : ""
          }`}
          style={{
            left: panelRect.x,
            top: panelRect.y,
            width: panelRect.width,
            height: panelRect.height,
          }}
          role="dialog"
          aria-modal="false"
          aria-label="Impact Assistant"
        >
          <header
            className={`dashboard-assistant-header ${
              maximized ? "" : "dashboard-assistant-header--draggable"
            }`}
            onPointerDown={startPanelDrag}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative shrink-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#007bff] to-[#0069d9] text-white">
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.75}
                      d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z"
                    />
                  </svg>
                </div>
                <span
                  className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500"
                  title="Available"
                />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-slate-900">
                  Impact Assistant
                </h2>
                <p className="truncate text-xs text-slate-500">{contextLine}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <IconButton
                label={maximized ? "Restore window size" : "Maximize window"}
                onClick={toggleMaximize}
              >
                {maximized ? (
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25"
                    />
                  </svg>
                ) : (
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
                    />
                  </svg>
                )}
              </IconButton>
              <IconButton label="Close assistant" onClick={closeAssistant}>
                <svg
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </IconButton>
            </div>
          </header>

          <div className="dashboard-assistant-messages">
            {messages.length === 0 && (
              <div className="dashboard-assistant-welcome">
                <p className="text-sm font-medium text-slate-800">
                  How can I help?
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                  {onImportCase
                    ? "I can explain this wizard step, what’s blocking progress, and what to do next."
                    : "I can help with document uploads, HS classification workflow, and using this dashboard."}
                </p>
                <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Suggested questions
                </p>
                <ul className="mt-2 space-y-2">
                  {suggestions.map((s) => (
                    <li key={s}>
                      <button
                        type="button"
                        onClick={() => send(s)}
                        disabled={loading}
                        className="w-full rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-left text-xs font-medium leading-snug text-slate-700 transition-colors hover:border-[#007bff]/35 hover:bg-blue-50/50 hover:text-[#007bff] disabled:opacity-50"
                      >
                        {s}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {messages.map((msg) =>
              msg.role === "user" ? (
                <div key={msg.id} className="flex justify-end gap-2.5">
                  <div className="min-w-0 max-w-[calc(100%-2.75rem)]">
                    <p className="mb-1 text-right text-[11px] font-semibold text-slate-500">
                      {userLabel}
                    </p>
                    <div className="rounded-2xl rounded-tr-md bg-[#007bff] px-3.5 py-2.5 text-sm leading-relaxed text-white">
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    </div>
                  </div>
                  <UserAvatar user={user} className="h-9 w-9" />
                </div>
              ) : (
                <div key={msg.id} className="flex gap-2.5">
                  <AssistantMark />
                  <div className="min-w-0 max-w-[calc(100%-2.75rem)]">
                    <p className="mb-1 text-[11px] font-semibold text-slate-500">
                      Impact Assistant
                    </p>
                    <div className="rounded-2xl rounded-tl-md border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-800">
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    </div>
                  </div>
                </div>
              ),
            )}
            {loading && (
              <div className="flex gap-2.5">
                <AssistantMark />
                <div className="rounded-2xl rounded-tl-md border border-slate-200/80 bg-slate-50 px-3.5 py-3 text-sm text-slate-500">
                  <span className="sr-only">Assistant is thinking</span>
                  <ThinkingDots />
                </div>
              </div>
            )}
            {error && (
              <p className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}
            <div ref={messagesEndRef} />
          </div>

          <footer className="dashboard-assistant-composer">
            <div className="dashboard-assistant-composer-inner">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  onImportCase
                    ? "Ask about this step or what to do next…"
                    : "Message Impact Assistant…"
                }
                rows={2}
                className="dashboard-assistant-input"
                disabled={loading}
                aria-label="Message"
              />
              <button
                type="button"
                onClick={() => send()}
                disabled={!input.trim() || loading}
                className="dashboard-assistant-send"
                aria-label="Send message"
              >
                <svg
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 12h14m-7-7l7 7-7 7"
                  />
                </svg>
              </button>
            </div>
            <p className="mt-2 text-center text-[10px] text-slate-400">
              AI guidance only — verify HS codes and declarations with your
              compliance team.
            </p>
          </footer>
          {!maximized ? (
            <div
              className="dashboard-assistant-resize-handle"
              onPointerDown={startPanelResize}
              title="Resize"
              aria-label="Resize chat window"
              role="separator"
              aria-orientation="horizontal"
            />
          ) : null}
        </div>
      ) : null}
    </>
  );
}
