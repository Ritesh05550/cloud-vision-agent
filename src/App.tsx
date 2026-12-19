import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bot, Snowflake, Upload } from 'lucide-react';
import { FestiveHeader } from './components/FestiveHeader';
import { UploadPanel } from './components/UploadPanel';
import { FaceRecordCard } from './components/FaceRecordCard';
import { PhotoLightbox } from './components/PhotoLightbox';
import { SnowfallCanvas } from './components/SnowfallCanvas';
import { AgentChatDrawer } from './components/AgentChatDrawer';
import { DeveloperProfileSection } from './components/DeveloperProfileSection';
import { FeedbackSection } from './components/FeedbackSection';
import { apiFetchJson, fileToBase64, formatFriendlyUiError } from './lib/http';
import type { FaceEntity, FeedbackItem, FilterMode } from './types';

function HollySprigOrnament() {
  return (
    <svg
      width="28"
      height="20"
      viewBox="0 0 28 20"
      fill="none"
      aria-hidden="true"
      className="inline-block shrink-0 align-middle"
    >
      <path
        d="M12 11C7 10 4 6 2 3C5 3 9 4 12 8C11 5 12 2 14 1C15 3 16 6 14 10"
        fill="#1E4D3B"
      />
      <path
        d="M15 11C20 10 23 6 26 3C22 3 19 4 16 8"
        fill="#2F6F52"
      />
      <circle cx="13" cy="12.5" r="2.3" fill="#A62626" />
      <circle cx="16.5" cy="13.5" r="2" fill="#C93434" />
      <circle cx="14.5" cy="15.8" r="1.8" fill="#8D1E1E" />
    </svg>
  );
}

export default function App() {
  const [faces, setFaces] = useState<FaceEntity[]>([]);
  const [feedbackList, setFeedbackList] = useState<FeedbackItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [reanalyzingId, setReanalyzingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [snowEnabled, setSnowEnabled] = useState(true);
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [isAgentOpen, setIsAgentOpen] = useState(false);
  const [activeAgentFaceId, setActiveAgentFaceId] = useState<string | null>(null);
  const [agentReturnFocusEl, setAgentReturnFocusEl] = useState<HTMLElement | null>(null);

  const loadInitialData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [facesData, feedbackData] = await Promise.all([
        apiFetchJson<{ faces?: FaceEntity[] }>('/api/faces'),
        apiFetchJson<{ feedback?: FeedbackItem[] }>('/api/feedback').catch(() => ({
          feedback: [],
        })),
      ]);

      const loadedFaces = Array.isArray(facesData.faces) ? facesData.faces : [];
      setFaces(loadedFaces);
      if (loadedFaces.length > 0) {
        setActiveAgentFaceId(loadedFaces[0].id);
      }

      setFeedbackList(Array.isArray(feedbackData.feedback) ? feedbackData.feedback : []);
    } catch (err) {
      setErrorMessage(
        formatFriendlyUiError(
          err,
          "We couldn't load the sample gallery right now. Please refresh in a moment."
        )
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    const root = document.documentElement;
    if (isFullscreen) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    return () => {
      root.classList.remove('dark');
    };
  }, [isFullscreen]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [isFullscreen]);

  const toggleFullscreen = useCallback(async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    if (next) {
      try {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        // Sandboxed iframe fallback uses full-viewport dark cozy mode
      }
    } else {
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore exit error
      }
    }
  }, [isFullscreen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (isInput) return;

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.key === 'Escape' && isFullscreen && !lightboxId && !isAgentOpen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, lightboxId, isAgentOpen, toggleFullscreen]);

  const uploadPhotoViaApi = async (file: File, whoIsThis: string): Promise<FaceEntity> => {
    type UploadPayload = {
      face?: FaceEntity;
      error?: string;
      details?: string;
    };

    const imageBase64 = await fileToBase64(file);
    const data = await apiFetchJson<UploadPayload>(
      '/api/upload',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          filename: file.name,
          whoIsThis,
        }),
      },
      { timeoutMs: 30000 }
    );

    if (!data.face) {
      throw new Error(
        data.details ||
          data.error ||
          "We couldn't verify this photo right now. Please try again in a moment."
      );
    }
    return data.face;
  };

  const handleUpload = async (file: File, whoIsThis: string) => {
    setErrorMessage(null);
    setIsUploading(true);
    try {
      const uploadedFace = await uploadPhotoViaApi(file, whoIsThis);

      // Hold image preview strictly in browser tab memory (never saved on server or localStorage)
      const localObjectUrl = URL.createObjectURL(file);
      const ephemeralEntry: FaceEntity = {
        ...uploadedFace,
        image_public_url: localObjectUrl,
        isEphemeral: true,
        localFile: file,
        userProvidedName: whoIsThis || undefined,
      };

      setFaces((prev) => [ephemeralEntry, ...prev]);
      setActiveAgentFaceId(ephemeralEntry.id);
      setFilter('all');
    } catch (err) {
      const message = formatFriendlyUiError(
        err,
        "We couldn't verify this photo right now. Please try again in a moment."
      );
      setErrorMessage(message);
      throw err;
    } finally {
      setIsUploading(false);
    }
  };

  const handleReanalyze = async (id: string) => {
    setErrorMessage(null);
    setReanalyzingId(id);
    try {
      const target = faces.find((f) => f.id === id);
      if (!target) return;

      if (target.isEphemeral && target.localFile) {
        const refreshedFace = await uploadPhotoViaApi(
          target.localFile,
          target.userProvidedName || ''
        );
        setFaces((prev) =>
          prev.map((item) =>
            item.id === id
              ? {
                  ...refreshedFace,
                  id: item.id,
                  image_public_url: item.image_public_url,
                  isEphemeral: true,
                  localFile: item.localFile,
                  userProvidedName: item.userProvidedName,
                }
              : item
          )
        );
      } else {
        const data = await apiFetchJson<{
          face?: FaceEntity;
          error?: string;
          details?: string;
        }>(
          `/api/faces/${encodeURIComponent(id)}/analyze`,
          {
            method: 'POST',
          },
          { timeoutMs: 25000 }
        );
        if (!data.face) {
          throw new Error(
            data.details ||
              data.error ||
              "We couldn't verify this photo right now. Please try again in a moment."
          );
        }
        setFaces((prev) =>
          prev.map((item) => (item.id === id ? data.face! : item))
        );
      }
    } catch (err) {
      setErrorMessage(
        formatFriendlyUiError(
          err,
          "We couldn't verify this photo right now. Please try again in a moment."
        )
      );
    } finally {
      setReanalyzingId(null);
    }
  };

  const handleDelete = (id: string) => {
    setErrorMessage(null);
    const target = faces.find((f) => f.id === id);
    if (target?.isEphemeral && target.image_public_url.startsWith('blob:')) {
      URL.revokeObjectURL(target.image_public_url);
    }
    setFaces((prev) => prev.filter((item) => item.id !== id));
    if (lightboxId === id) setLightboxId(null);
    if (activeAgentFaceId === id) setActiveAgentFaceId(null);
  };

  const handleClearEphemeralUploads = () => {
    faces.forEach((f) => {
      if (f.isEphemeral && f.image_public_url.startsWith('blob:')) {
        URL.revokeObjectURL(f.image_public_url);
      }
    });
    setFaces((prev) => prev.filter((f) => !f.isEphemeral));
    setLightboxId(null);
  };

  const handleVoteCard = async (cardId: string, vote: 'up' | 'down') => {
    try {
      await apiFetchJson('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardId, vote }),
      });
    } catch {
      // Non-blocking lightweight vote
    }
  };

  const handleSubmitFeedback = async (payload: {
    senderName: string;
    rating: number;
    message: string;
  }) => {
    const data = await apiFetchJson<{ feedback?: FeedbackItem; error?: string }>('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!data.feedback) {
      throw new Error(data.error || 'Unable to submit feedback.');
    }
    setFeedbackList((prev) => [data.feedback!, ...prev]);
  };

  const filteredFaces = useMemo(() => {
    if (filter === 'joyful') {
      return faces.filter(
        (f) => f.joy === 'VERY_LIKELY' || f.joy === 'LIKELY' || f.joy === 'POSSIBLE'
      );
    }
    if (filter === 'other') {
      return faces.filter(
        (f) =>
          f.joy === 'NOT_APPLICABLE' ||
          f.joy === 'UNLIKELY' ||
          f.joy === 'VERY_UNLIKELY'
      );
    }
    return faces;
  }, [faces, filter]);

  const lightboxIndex = useMemo(
    () => filteredFaces.findIndex((f) => f.id === lightboxId),
    [filteredFaces, lightboxId]
  );
  const activeLightboxEntry =
    lightboxIndex >= 0 ? filteredFaces[lightboxIndex] : null;

  const jumpToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      id="top"
      className={`min-h-screen relative transition-colors duration-300 ${
        isFullscreen
          ? 'fixed inset-0 z-30 overflow-y-auto bg-[#111D17] text-[#F7F2EA]'
          : 'bg-[#FAF7F2] text-[#231F1D]'
      }`}
    >
      {isFullscreen && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_right,rgba(180,123,43,0.14),transparent_48%),radial-gradient(circle_at_bottom_left,rgba(166,38,38,0.12),transparent_52%)]"
        />
      )}

      <SnowfallCanvas isDarkTheme={isFullscreen} snowEnabled={snowEnabled} />

      <div className="relative z-10 flex flex-col min-h-screen">
        <FestiveHeader
          filter={filter}
          onFilterChange={setFilter}
          onJumpToSection={jumpToSection}
          onOpenAgent={() => {
            if (!activeAgentFaceId && faces.length > 0) {
              setActiveAgentFaceId(faces[0].id);
            }
            setAgentReturnFocusEl(document.activeElement as HTMLElement | null);
            setIsAgentOpen(true);
          }}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => void toggleFullscreen()}
        />

        <main
          className={`flex-1 w-full mx-auto px-6 transition-all duration-300 ${
            isFullscreen ? 'max-w-5xl py-10 sm:py-12' : 'max-w-4xl py-8 sm:py-10'
          }`}
        >
          {/* Main Heading & Description */}
          <section className="mb-8 space-y-3">
            <div className="flex items-start gap-3">
              <h1 className="font-display text-3xl sm:text-[34px] font-bold tracking-tight text-[#1E4D3B] dark:text-[#FAF7F2] leading-tight text-balance">
                Cloud Vision Agent
              </h1>
              <span className="mt-1.5 hidden sm:inline-block">
                <HollySprigOrnament />
              </span>
            </div>

            <p className="text-[15px] sm:text-base leading-relaxed text-[#4E4742] dark:text-[#D1CBC0] max-w-2xl">
              Upload any photo to inspect expression, joy likelihood, clothing, and setting—or explore
              the saved gallery of 10 profiles and 2 holiday scenes and chat with our positive,
              honest AI Verification Agent.
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6B625B] dark:text-[#9DB0A5]">
              <span>Touch anywhere on the screen for a gentle snowfall.</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#1E4D3B] dark:text-[#F2C97D]">
                Developed by Korthiwada Ritesh Kumar
              </span>
            </div>
          </section>

          {/* Clean Upload Form */}
          <div className="mb-9">
            <UploadPanel
              onUpload={handleUpload}
              isUploading={isUploading}
              errorMessage={errorMessage}
              onClearError={() => setErrorMessage(null)}
            />
          </div>

          {/* Filter + Agent + Ambient Snow Toolbar */}
          <div
            id="gallery-section"
            className="scroll-mt-32 flex flex-wrap items-center justify-between gap-4 pb-6 mb-7 border-b border-[#E3DACB] dark:border-[#243B30]"
          >
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EFE7DA] dark:bg-[#192B22] border border-[#E3DACB] dark:border-[#263E32]">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === 'all'
                    ? 'bg-[#FFFFFF] dark:bg-[#274235] text-[#231F1D] dark:text-[#FAF7F2] shadow-xs'
                    : 'text-[#5A534D] dark:text-[#B8C4BC] hover:text-[#231F1D] dark:hover:text-[#FAF7F2]'
                }`}
              >
                All ({faces.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('joyful')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === 'joyful'
                    ? 'bg-[#FFFFFF] dark:bg-[#274235] text-[#231F1D] dark:text-[#FAF7F2] shadow-xs'
                    : 'text-[#5A534D] dark:text-[#B8C4BC] hover:text-[#231F1D] dark:hover:text-[#FAF7F2]'
                }`}
              >
                Joyful Faces
              </button>
              <button
                type="button"
                onClick={() => setFilter('other')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === 'other'
                    ? 'bg-[#FFFFFF] dark:bg-[#274235] text-[#231F1D] dark:text-[#FAF7F2] shadow-xs'
                    : 'text-[#5A534D] dark:text-[#B8C4BC] hover:text-[#231F1D] dark:hover:text-[#FAF7F2]'
                }`}
              >
                Other Scenes
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {faces.some((f) => f.isEphemeral) && (
                <button
                  type="button"
                  onClick={handleClearEphemeralUploads}
                  className="inline-flex items-center gap-1.5 py-1.5 px-3 text-xs font-medium rounded-lg border border-[#E6B8B8] dark:border-[#6E2D2D] bg-[#FDF2F2] hover:bg-[#FCE6E6] dark:bg-[#311818] dark:hover:bg-[#3D1E1E] text-[#8B1E1E] dark:text-[#F5B8B8] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Clear My Uploads</span>
                </button>
              )}

              <button
                type="button"
                onClick={(e) => {
                  if (!activeAgentFaceId && faces.length > 0) {
                    setActiveAgentFaceId(faces[0].id);
                  }
                  setAgentReturnFocusEl(e.currentTarget);
                  setIsAgentOpen(true);
                }}
                className="inline-flex items-center gap-1.5 py-1.5 px-3 text-xs font-semibold rounded-lg bg-[#1E4D3B] hover:bg-[#173B2D] dark:bg-[#B47B2B] dark:hover:bg-[#9C6821] text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                <span>AI Agent Bot</span>
              </button>

              <button
                type="button"
                onClick={() => setSnowEnabled((prev) => !prev)}
                aria-pressed={snowEnabled}
                className="inline-flex items-center gap-2 py-1.5 px-3 text-xs font-medium rounded-lg border border-[#DED4C4] dark:border-[#2C4639] bg-[#FFFFFF] dark:bg-[#17271F] hover:bg-[#F7F2EA] dark:hover:bg-[#1F342A] text-[#3F3A36] dark:text-[#DFD7CA] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Snowflake
                  className={`w-3.5 h-3.5 ${
                    snowEnabled
                      ? 'text-[#1E4D3B] dark:text-[#F2C97D]'
                      : 'text-[#8C8278] dark:text-[#6B7F73]'
                  }`}
                  aria-hidden="true"
                />
                <span>Ambient Snow: {snowEnabled ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>

          {/* Photo Feed (Saved 10 profiles + 2 holiday scenes + ephemeral uploads) */}
          {isLoading ? (
            <div className="space-y-8" aria-label="Loading photos">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="border-b border-[#E7DFD1] dark:border-[#243B30] pb-8 space-y-3"
                >
                  <div className="w-[200px] h-[200px] rounded-xl bg-[#EFE7DA] dark:bg-[#1B2D24] animate-pulse" />
                  <div className="h-4 w-72 rounded bg-[#EFE7DA] dark:bg-[#1B2D24]" />
                  <div className="h-4 w-52 rounded bg-[#EFE7DA] dark:bg-[#1B2D24]" />
                </div>
              ))}
            </div>
          ) : filteredFaces.length === 0 ? (
            <div className="rounded-xl border border-[#E3DACB] dark:border-[#263E32] bg-[#FFFFFF] dark:bg-[#17271F] p-10 text-center space-y-3">
              <p className="font-display text-lg font-semibold text-[#231F1D] dark:text-[#FAF7F2]">
                No photos match this view yet
              </p>
              <p className="text-sm text-[#5A534D] dark:text-[#C5BEB3] max-w-md mx-auto">
                Upload a photo above so the AI Agent can check its visual details and answer your
                questions.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (filter !== 'all') {
                      setFilter('all');
                    } else {
                      jumpToSection('upload-section');
                    }
                  }}
                  className="inline-flex items-center gap-2 py-2 px-4 text-sm font-semibold rounded-lg bg-[#1E4D3B] hover:bg-[#173B2D] text-white transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>{filter !== 'all' ? 'Show All Photos' : 'Upload First Photo'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              {filteredFaces.map((entry) => (
                <FaceRecordCard
                  key={entry.id}
                  entry={entry}
                  isFullscreen={isFullscreen}
                  isReanalyzing={reanalyzingId === entry.id}
                  onZoom={(item) => setLightboxId(item.id)}
                  onAskAgent={(item, triggerEl) => {
                    setActiveAgentFaceId(item.id);
                    setAgentReturnFocusEl(triggerEl);
                    setIsAgentOpen(true);
                  }}
                  onReanalyze={(id) => void handleReanalyze(id)}
                  onDelete={(id) => void handleDelete(id)}
                  onVoteCard={(cardId, vote) => void handleVoteCard(cardId, vote)}
                />
              ))}
            </div>
          )}

          {/* Persistent Developer Profile & Certification Badge */}
          <DeveloperProfileSection />

          {/* Gmail Experience & Feedback Section */}
          <FeedbackSection
            feedbackList={feedbackList}
            onSubmitFeedback={handleSubmitFeedback}
          />
        </main>

        <footer className="max-w-4xl w-full mx-auto px-6 py-6 border-t border-[#E3DACB] dark:border-[#243B30] text-xs text-[#6B625B] dark:text-[#9DB0A5] flex flex-wrap items-center justify-between gap-3">
          <span className="font-medium text-[#231F1D] dark:text-[#FAF7F2]">
            Developed by Korthiwada Ritesh Kumar · 10 profiles &amp; 2 holiday scenes
          </span>
          <span>Press F for Full Screen · Touch anywhere for snow</span>
        </footer>
      </div>

      <PhotoLightbox
        entry={activeLightboxEntry}
        hasPrev={lightboxIndex > 0}
        hasNext={lightboxIndex >= 0 && lightboxIndex < filteredFaces.length - 1}
        onPrev={() => {
          if (lightboxIndex > 0) {
            setLightboxId(filteredFaces[lightboxIndex - 1].id);
          }
        }}
        onNext={() => {
          if (lightboxIndex >= 0 && lightboxIndex < filteredFaces.length - 1) {
            setLightboxId(filteredFaces[lightboxIndex + 1].id);
          }
        }}
        onClose={() => setLightboxId(null)}
      />

      <AgentChatDrawer
        isOpen={isAgentOpen}
        faces={faces}
        activeFaceId={activeAgentFaceId}
        onSelectFace={(id) => setActiveAgentFaceId(id)}
        onClose={() => setIsAgentOpen(false)}
        returnFocusTo={agentReturnFocusEl}
      />
    </div>
  );
}
