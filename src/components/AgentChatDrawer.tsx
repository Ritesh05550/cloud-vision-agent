import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Bot, ExternalLink, Loader2, RotateCcw, Send, ShieldCheck, X } from 'lucide-react';
import { apiFetchJson, fileToBase64, formatFriendlyUiError } from '../lib/http';
import {
  EditorialPortraitVisual,
  isMonogramImageUrl,
} from './EditorialPortraitVisual';
import type { ChatMessage, FaceEntity } from '../types';

interface AgentChatDrawerProps {
  isOpen: boolean;
  faces: FaceEntity[];
  activeFaceId: string | null;
  onSelectFace: (id: string) => void;
  onClose: () => void;
  returnFocusTo?: HTMLElement | null;
}

const MAX_CHAT_CHARS = 1000;

function getQuickQuestions(face: FaceEntity): string[] {
  const primary = face.persons[0];
  if (primary && primary.isPublicFigure) {
    return [
      'Who are they and what did they develop?',
      'What are their key achievements?',
      'Verify age, role & photo properties',
      'Describe the style in this photo',
    ];
  }
  return [
    'Describe the photo properties & lighting',
    'Describe the style in this photo',
    'Tell me about the expression and holiday setting',
    'Summarize every detail you observed',
  ];
}

function buildProactiveGreeting(face: FaceEntity): string {
  const primary = face.persons[0];
  const subjectName = primary ? primary.name : face.blob_name;

  if (primary && primary.isPublicFigure) {
    return (
      `Hello! I've looked over the details for ${subjectName}. ` +
      `Here are a few highlights celebrating their work, style, and expression—feel free to ask any follow-up question!`
    );
  }
  if (primary) {
    return (
      `Hello! I've looked over the details for ${subjectName}. ` +
      `Here are a few positive highlights from what is visibly shown in the photo—ask anything you'd like to explore!`
    );
  }
  return (
    `Hello! I've looked over the details for ${face.blob_name}. ` +
    `Here are a few highlights from the scene—feel free to ask about the mood or setting!`
  );
}

export function AgentChatDrawer({
  isOpen,
  faces,
  activeFaceId,
  onSelectFace,
  onClose,
  returnFocusTo,
}: AgentChatDrawerProps) {
  const [histories, setHistories] = useState<Record<string, ChatMessage[]>>({});
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [failedBubble, setFailedBubble] = useState<{
    faceId: string;
    question: string;
    message: string;
  } | null>(null);

  const drawerRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const prevOpenRef = useRef(false);

  const activeFace = faces.find((f) => f.id === activeFaceId) ?? faces[0] ?? null;
  const activeMessages = activeFace ? histories[activeFace.id] ?? [] : [];

  // Manage focus entry & restoration when drawer opens/closes
  useEffect(() => {
    if (isOpen && !prevOpenRef.current) {
      requestAnimationFrame(() => {
        closeBtnRef.current?.focus();
      });
    } else if (!isOpen && prevOpenRef.current) {
      if (returnFocusTo && document.contains(returnFocusTo)) {
        returnFocusTo.focus();
      }
    }
    prevOpenRef.current = isOpen;
  }, [isOpen, returnFocusTo]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, isSending, failedBubble]);

  if (!isOpen) return null;

  const handleTrapKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab' || !drawerRef.current) return;
    const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const sendQuestion = async (question: string, isRetry = false) => {
    const trimmed = question.trim().slice(0, MAX_CHAT_CHARS);
    if (!trimmed || !activeFace || isSending) return;

    setFailedBubble(null);
    const currentId = activeFace.id;
    const existingHistory = histories[currentId] ?? [];

    // Do not duplicate the user bubble if retrying the last failed turn
    const historyForRequest = existingHistory.slice(-10).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    if (!isRetry) {
      const userMsg: ChatMessage = {
        role: 'user',
        text: trimmed,
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setHistories((prev) => ({
        ...prev,
        [currentId]: [...(prev[currentId] ?? []), userMsg],
      }));
      setInputValue('');
    } else {
      // Remove duplicate trailing user message when constructing context for retry
      if (
        historyForRequest.length > 0 &&
        historyForRequest[historyForRequest.length - 1].role === 'user' &&
        historyForRequest[historyForRequest.length - 1].text === trimmed
      ) {
        historyForRequest.pop();
      }
    }

    setIsSending(true);

    try {
      const contextString = JSON.stringify({
        filename: activeFace.blob_name,
        verificationStatus: activeFace.verificationStatus,
        joyLikelihood: activeFace.joy,
        faceCount: activeFace.faceCount,
        setting: activeFace.setting,
        photoProperties: activeFace.photoProperties,
        nameSource: activeFace.nameSource,
        persons: activeFace.persons,
        positiveHighlights: activeFace.positiveHighlights,
        agentSummary: activeFace.agentSummary,
      });

      type ChatResponsePayload = {
        reply?: string;
        sources?: { title: string; uri: string }[];
        error?: string;
        details?: string;
      };

      let data: ChatResponsePayload;
      if (activeFace.isEphemeral && activeFace.localFile) {
        const imageBase64 = await fileToBase64(activeFace.localFile);
        data = await apiFetchJson<ChatResponsePayload>(
          '/api/chat',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: trimmed,
              history: historyForRequest,
              context: contextString,
              imageBase64,
            }),
          },
          { timeoutMs: 30000 }
        );
      } else {
        data = await apiFetchJson<ChatResponsePayload>(
          '/api/chat',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: trimmed,
              history: historyForRequest,
              context: contextString,
            }),
          },
          { timeoutMs: 30000 }
        );
      }

      if (!data.reply) {
        throw new Error(
          data.details ||
            data.error ||
            "We couldn't verify this photo right now. Please try again in a moment."
        );
      }

      const botMsg: ChatMessage = {
        role: 'model',
        text: data.reply,
        sources: Array.isArray(data.sources) ? data.sources : [],
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setHistories((prev) => ({
        ...prev,
        [currentId]: [...(prev[currentId] ?? []), botMsg],
      }));
    } catch (err) {
      setFailedBubble({
        faceId: currentId,
        question: trimmed,
        message: formatFriendlyUiError(
          err,
          "We couldn't reach the AI Agent right now. Please try again."
        ),
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(inputValue, false);
  };

  const quickQuestions = activeFace ? getQuickQuestions(activeFace) : [];
  const highlights =
    activeFace?.positiveHighlights && activeFace.positiveHighlights.length > 0
      ? activeFace.positiveHighlights.slice(0, 2)
      : activeFace
        ? [activeFace.observation]
        : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Interactive AI Verification Agent Chat"
      className="fixed inset-0 z-40 flex justify-end bg-[#0C1611]/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <aside
        ref={drawerRef}
        onKeyDown={handleTrapKeyDown}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg h-full bg-[#FAF7F2] dark:bg-[#13221B] text-[#231F1D] dark:text-[#F5EFE6] border-l border-[#E3DACB] dark:border-[#263E32] shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E3DACB] dark:border-[#243B30] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#1E4D3B] dark:bg-[#B47B2B] text-white flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold truncate">
                AI Verification Agent
              </h2>
              <p className="text-xs text-[#5A534D] dark:text-[#A4B3AA] truncate">
                Positive highlights &amp; honest Q&amp;A
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close AI Agent chat"
            className="p-2 rounded-lg text-[#5A534D] hover:text-[#231F1D] hover:bg-[#EFE7DA] dark:text-[#C5BEB3] dark:hover:text-white dark:hover:bg-[#1F342A] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A62626]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Photo Selector */}
        {faces.length > 0 && activeFace ? (
          <div className="px-5 py-3.5 border-b border-[#E3DACB] dark:border-[#243B30] bg-[#FFFFFF] dark:bg-[#17271F] space-y-2.5">
            <div className="flex items-center gap-3">
              {isMonogramImageUrl(activeFace.image_public_url) ? (
                <EditorialPortraitVisual value={activeFace.image_public_url} variant="mini" />
              ) : (
                <img
                  src={activeFace.image_public_url}
                  alt={activeFace.blob_name}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg object-cover border border-[#DED4C4] dark:border-[#2F4D3E] shrink-0"
                />
              )}
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="agent-photo-select"
                  className="block text-[11px] font-medium text-[#6B625B] dark:text-[#9DB0A5] mb-1"
                >
                  Inspecting Card
                </label>
                <select
                  id="agent-photo-select"
                  value={activeFace.id}
                  onChange={(e) => {
                    setFailedBubble(null);
                    onSelectFace(e.target.value);
                  }}
                  className="w-full text-xs font-medium rounded-md border border-[#DED4C4] dark:border-[#2F4D3E] bg-[#FAF7F2] dark:bg-[#13221B] px-2.5 py-1.5 text-[#231F1D] dark:text-[#F5EFE6]"
                >
                  {faces.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.blob_name} ({f.joy})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-[#1E4D3B] dark:text-[#7CE0AD]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="font-medium truncate">{activeFace.verificationStatus}</span>
            </div>
          </div>
        ) : (
          <div className="px-5 py-6 text-sm text-[#5A534D] dark:text-[#C5BEB3]">
            Upload a photo first so the AI Agent can analyze and discuss its details.
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {activeFace && (
            <div className="flex flex-col items-start">
              <div className="max-w-[92%] rounded-xl px-4 py-3 text-sm leading-relaxed bg-[#FFFFFF] dark:bg-[#17271F] border border-[#E3DACB] dark:border-[#263E32] text-[#231F1D] dark:text-[#F5EFE6] space-y-2.5">
                <p className="text-xs font-semibold text-[#1E4D3B] dark:text-[#F2C97D]">
                  AI Verification Agent
                </p>
                <p>{buildProactiveGreeting(activeFace)}</p>

                {highlights.length > 0 && (
                  <ul className="pt-2 border-t border-[#EFE7DA] dark:border-[#243B30] space-y-1 text-xs text-[#4E4742] dark:text-[#C5BEB3] list-disc pl-4">
                    {highlights.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
              <span className="mt-1 text-[11px] font-mono-tabular text-[#7D7368] dark:text-[#8FA899]">
                AI Agent · Ready
              </span>
            </div>
          )}

          {activeFace && activeMessages.length === 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#6B625B] dark:text-[#9DB0A5]">
                Quick questions:
              </p>
              <div className="flex flex-wrap gap-2">
                {quickQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendQuestion(q, false)}
                    disabled={isSending}
                    className="text-left text-xs px-3 py-2 rounded-lg border border-[#DED4C4] dark:border-[#2F4D3E] bg-[#FFFFFF] hover:bg-[#F2ECE1] dark:bg-[#17271F] dark:hover:bg-[#1F342A] text-[#231F1D] dark:text-[#F5EFE6] transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeMessages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#A62626] text-white'
                    : 'bg-[#FFFFFF] dark:bg-[#17271F] border border-[#E3DACB] dark:border-[#263E32] text-[#231F1D] dark:text-[#F5EFE6]'
                }`}
              >
                {msg.text}

                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-[#E3DACB] dark:border-[#263E32] space-y-1">
                    <p className="text-[11px] font-semibold text-[#6B625B] dark:text-[#9DB0A5]">
                      Verified Sources
                    </p>
                    {msg.sources.map((src, sIdx) => (
                      <a
                        key={sIdx}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-xs text-[#1E4D3B] dark:text-[#7CE0AD] hover:underline truncate"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
              {msg.createdAt && (
                <span className="mt-1 text-[11px] font-mono-tabular text-[#7D7368] dark:text-[#8FA899]">
                  {msg.role === 'user' ? 'You' : 'AI Agent'} · {msg.createdAt}
                </span>
              )}
            </div>
          ))}

          {isSending && (
            <div
              aria-live="polite"
              className="flex items-center gap-2 text-xs text-[#5A534D] dark:text-[#C5BEB3] py-1"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1E4D3B] dark:text-[#F2C97D]" />
              <span>Verifying details...</span>
            </div>
          )}

          {failedBubble && activeFace && failedBubble.faceId === activeFace.id && (
            <div
              role="alert"
              className="max-w-[90%] rounded-xl px-4 py-3 text-xs bg-[#FDF2F2] dark:bg-[#311818] border border-[#E6B8B8] dark:border-[#6E2D2D] text-[#8B1E1E] dark:text-[#F5B8B8] space-y-2"
            >
              <p>{failedBubble.message}</p>
              <button
                type="button"
                onClick={() => void sendQuestion(failedBubble.question, true)}
                disabled={isSending}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#A62626] hover:bg-[#8D1E1E] text-white font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Form (1,000 char cap) */}
        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-[#E3DACB] dark:border-[#243B30] bg-[#FFFFFF] dark:bg-[#17271F] space-y-1.5"
        >
          <div className="flex items-center gap-2.5">
            <input
              type="text"
              maxLength={MAX_CHAT_CHARS}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              disabled={!activeFace || isSending}
              aria-label="Ask the AI Verification Agent a question"
              placeholder={
                activeFace
                  ? 'Ask about achievements, style, or details...'
                  : 'Upload a photo to chat with the agent'
              }
              className="flex-1 min-w-0 rounded-lg border border-[#DED4C4] dark:border-[#2F4D3E] bg-[#FAF7F2] dark:bg-[#111D17] px-3.5 py-2.5 text-sm text-[#231F1D] dark:text-[#F5EFE6] placeholder:text-[#8C8278] focus:outline-none focus:ring-2 focus:ring-[#1E4D3B]"
            />
            <button
              type="submit"
              disabled={!activeFace || !inputValue.trim() || isSending}
              aria-label="Send question to AI Agent"
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-[#1E4D3B] hover:bg-[#173B2D] dark:bg-[#B47B2B] dark:hover:bg-[#9C6821] disabled:opacity-45 text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Ask</span>
            </button>
          </div>
          {inputValue.length > 800 && (
            <p className="text-[11px] font-mono-tabular text-[#7D7368] dark:text-[#8FA899] text-right">
              {inputValue.length} / {MAX_CHAT_CHARS}
            </p>
          )}
        </form>
      </aside>
    </div>
  );
}
