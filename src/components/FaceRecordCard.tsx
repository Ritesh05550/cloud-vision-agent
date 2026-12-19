import { useState } from 'react';
import { motion } from 'motion/react';
import {
  Bot,
  Camera,
  Expand,
  ExternalLink,
  HelpCircle,
  ImageOff,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smile,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  EditorialPortraitVisual,
  isMonogramImageUrl,
  parseMonogramValue,
} from './EditorialPortraitVisual';
import type { FaceEntity, JoyLikelihood } from '../types';

interface FaceRecordCardProps {
  entry: FaceEntity;
  isFullscreen: boolean;
  isReanalyzing: boolean;
  onZoom: (entry: FaceEntity) => void;
  onAskAgent: (entry: FaceEntity, triggerEl: HTMLButtonElement) => void;
  onReanalyze: (id: string) => void;
  onDelete: (id: string) => void;
  onVoteCard?: (cardId: string, vote: 'up' | 'down') => void;
}

function getJoyIndicator(joy: JoyLikelihood) {
  switch (joy) {
    case 'VERY_LIKELY':
    case 'LIKELY':
      return {
        colorClass: 'text-[#1E4D3B] dark:text-[#7CE0AD]',
        Icon: Smile,
      };
    case 'POSSIBLE':
      return {
        colorClass: 'text-[#9A6319] dark:text-[#F2C97D]',
        Icon: Sparkles,
      };
    case 'UNLIKELY':
    case 'VERY_UNLIKELY':
      return {
        colorClass: 'text-[#A62626] dark:text-[#F29B9B]',
        Icon: HelpCircle,
      };
    default:
      return {
        colorClass: 'text-[#5A534D] dark:text-[#B8C4BC]',
        Icon: HelpCircle,
      };
  }
}

export function FaceRecordCard({
  entry,
  isFullscreen,
  isReanalyzing,
  onZoom,
  onAskAgent,
  onReanalyze,
  onDelete,
  onVoteCard,
}: FaceRecordCardProps) {
  const [imageError, setImageError] = useState(false);
  const [voteState, setVoteState] = useState<'up' | 'down' | null>(null);
  const { colorClass, Icon } = getJoyIndicator(entry.joy);

  const thumbSizeClass = isFullscreen
    ? 'w-[220px] h-[220px] sm:w-[240px] sm:h-[240px]'
    : 'w-[200px] h-[200px]';

  const isMonogram = isMonogramImageUrl(entry.image_public_url);
  const monogramLabel = isMonogram
    ? `Monogram portrait for ${parseMonogramValue(entry.image_public_url).title}`
    : `${entry.blob_name} — Joy Likelihood: ${entry.joy}`;

  const handleVote = (vote: 'up' | 'down') => {
    setVoteState(vote);
    onVoteCard?.(entry.id, vote);
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="group border-b border-[#E7DFD1] dark:border-[#243B30] pb-9 last:border-b-0"
    >
      <div className="flex flex-col md:flex-row items-start gap-6">
        {/* Left: 200x200 Framed Photo or SVG Editorial Monogram */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => onZoom(entry)}
            aria-label={`Zoom into ${monogramLabel}`}
            className={`relative block ${thumbSizeClass} rounded-xl overflow-hidden border border-[#DED4C4] dark:border-[#2F4D3E] bg-[#F2ECE1] dark:bg-[#192B22] p-1.5 transition-transform duration-200 hover:scale-[1.015] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A62626] cursor-zoom-in text-left`}
          >
            {isMonogram ? (
              <EditorialPortraitVisual value={entry.image_public_url} variant="card" />
            ) : imageError ? (
              <div className="w-full h-full rounded-lg bg-gradient-to-br from-[#EFE7DA] to-[#E2D6C3] dark:from-[#1E3329] dark:to-[#14231B] flex flex-col items-center justify-center gap-2 p-4 text-center">
                <ImageOff className="w-6 h-6 text-[#7D7368] dark:text-[#8FA899]" aria-hidden="true" />
                <span className="text-xs font-medium text-[#5A534D] dark:text-[#C5BEB3] break-all line-clamp-2">
                  {entry.blob_name}
                </span>
              </div>
            ) : (
              <img
                src={entry.image_public_url}
                alt={monogramLabel}
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="w-full h-full object-cover rounded-lg"
              />
            )}

            <span
              aria-hidden="true"
              className="absolute bottom-3 right-3 p-1.5 rounded-md bg-[#111D17]/75 text-[#FAF7F2] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150"
            >
              <Expand className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>

        {/* Right: Readout + Person Details + Photo Properties */}
        <div className="flex-1 min-w-0 space-y-3">
          <div className="space-y-1.5 text-[15px] leading-relaxed">
            <p className="text-[#231F1D] dark:text-[#F5EFE6]">
              <span className="font-semibold break-all">{entry.blob_name}</span>{' '}
              <span className="text-[#5A534D] dark:text-[#C5BEB3]">was uploaded</span>{' '}
              <span className="font-mono-tabular text-[13.5px] text-[#3F3A36] dark:text-[#DFD7CA]">
                {entry.timestamp}
              </span>
              .
            </p>

            <p className="flex flex-wrap items-center gap-1.5 text-[#231F1D] dark:text-[#F5EFE6]">
              <span>Joy Likelihood for Face:</span>
              <span className={`inline-flex items-center gap-1.5 font-semibold ${colorClass}`}>
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{entry.joy}</span>
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-[#E3DACB] dark:border-[#263E32] bg-[#FFFFFF] dark:bg-[#17271F] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E4D3B] dark:text-[#7CE0AD]">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{entry.verificationStatus}</span>
              </span>

              <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-xs text-[#6B625B] dark:text-[#9DB0A5]">
                {entry.isEphemeral && (
                  <>
                    <span className="inline-flex items-center gap-1 font-sans text-[#1E4D3B] dark:text-[#7CE0AD]">
                      <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Private Session Only - Not Saved</span>
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span>
                  {entry.faceCount} {entry.faceCount === 1 ? 'person' : 'people'} detected
                </span>
              </div>
            </div>

            <p className="text-sm text-[#3F3A36] dark:text-[#DFD7CA] leading-relaxed">
              <span className="font-semibold text-[#231F1D] dark:text-[#FAF7F2]">Details: </span>
              {entry.agentSummary}
            </p>

            {/* Person Details */}
            {entry.persons.length > 0 && (
              <div className="pt-2.5 border-t border-[#EFE7DA] dark:border-[#243B30] space-y-3">
                {entry.persons.map((person, idx) => {
                  const showEstimate =
                    person.isPublicFigure ||
                    person.nameSource === 'user_provided' ||
                    person.nameSource === 'catalog';
                  return (
                    <div
                      key={idx}
                      className="space-y-2 text-xs text-[#4E4742] dark:text-[#C5BEB3]"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#231F1D] dark:text-[#FAF7F2]">
                        <UserCheck
                          className="w-4 h-4 text-[#A62626] dark:text-[#F2C97D] shrink-0"
                          aria-hidden="true"
                        />
                        <span>{person.name}</span>
                        {person.nameSource === 'visible_text' && (
                          <span className="text-xs font-medium text-[#1E4D3B] dark:text-[#7CE0AD]">
                            · Named from Visible Text
                          </span>
                        )}
                        {person.nameSource === 'user_provided' && (
                          <span className="text-xs font-medium text-[#9A6319] dark:text-[#F2C97D]">
                            · As Provided by You
                          </span>
                        )}
                        {person.nameSource === 'fictional_character' && (
                          <span className="text-xs font-medium text-[#1E4D3B] dark:text-[#7CE0AD]">
                            · Fictional Character
                          </span>
                        )}
                        {person.isPublicFigure && person.nameSource === 'catalog' && (
                          <span className="text-xs font-medium text-[#1E4D3B] dark:text-[#7CE0AD]">
                            · {entry.isSample ? 'Catalog Profile' : 'Public Figure Verified'}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-1 pl-6">
                        <div>
                          <span className="text-[#7D7368] dark:text-[#8FA899]">Age: </span>
                          <span className="font-medium text-[#231F1D] dark:text-[#F5EFE6]">
                            {showEstimate ? person.estimatedAge : 'Not estimated'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#7D7368] dark:text-[#8FA899]">Gender: </span>
                          <span className="font-medium text-[#231F1D] dark:text-[#F5EFE6]">
                            {showEstimate ? person.gender : 'Not estimated'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#7D7368] dark:text-[#8FA899]">Expression: </span>
                          <span className="font-medium text-[#231F1D] dark:text-[#F5EFE6]">
                            {person.expression}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1 pl-6 leading-relaxed">
                        <p>
                          <span className="text-[#7D7368] dark:text-[#8FA899]">Role: </span>
                          <span className="text-[#231F1D] dark:text-[#F5EFE6] font-medium">
                            {person.roleOrContext}
                          </span>
                        </p>
                        {person.clothingAndStyle && (
                          <p>
                            <span className="text-[#7D7368] dark:text-[#8FA899]">
                              Clothing and style:{' '}
                            </span>
                            <span className="text-[#3F3A36] dark:text-[#DFD7CA]">
                              {person.clothingAndStyle}
                            </span>
                          </p>
                        )}
                        {person.whoTheyAre && (
                          <p>
                            <span className="text-[#7D7368] dark:text-[#8FA899]">Who they are: </span>
                            <span className="text-[#3F3A36] dark:text-[#DFD7CA]">
                              {person.whoTheyAre}
                            </span>
                          </p>
                        )}
                        {person.famousFor && (
                          <p>
                            <span className="text-[#7D7368] dark:text-[#8FA899]">Famous for: </span>
                            <span className="text-[#3F3A36] dark:text-[#DFD7CA]">
                              {person.famousFor}
                            </span>
                          </p>
                        )}
                        {person.developedOrCreated &&
                          !person.developedOrCreated.toLowerCase().startsWith('not applicable') && (
                            <p>
                              <span className="text-[#7D7368] dark:text-[#8FA899]">
                                Developed / Created:{' '}
                              </span>
                              <span className="text-[#3F3A36] dark:text-[#DFD7CA]">
                                {person.developedOrCreated}
                              </span>
                            </p>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Photo Properties */}
            {entry.photoProperties && (
              <div className="pt-2.5 border-t border-[#EFE7DA] dark:border-[#243B30] space-y-1.5 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#1E4D3B] dark:text-[#F2C97D]">
                  <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Photo Properties</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[#4E4742] dark:text-[#C5BEB3] pl-5">
                  <p>
                    <span className="text-[#7D7368] dark:text-[#8FA899]">File: </span>
                    <span className="font-mono-tabular font-medium text-[#231F1D] dark:text-[#F5EFE6]">
                      {entry.photoProperties.format} · {entry.photoProperties.dimensions} ·{' '}
                      {entry.photoProperties.fileSize}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#7D7368] dark:text-[#8FA899]">Framing: </span>
                    <span className="text-[#231F1D] dark:text-[#F5EFE6]">
                      {entry.photoProperties.framing}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#7D7368] dark:text-[#8FA899]">Lighting: </span>
                    <span className="text-[#231F1D] dark:text-[#F5EFE6]">
                      {entry.photoProperties.lighting}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#7D7368] dark:text-[#8FA899]">Palette: </span>
                    <span className="text-[#231F1D] dark:text-[#F5EFE6]">
                      {entry.photoProperties.palette}
                    </span>
                  </p>
                  {entry.setting && (
                    <p className="sm:col-span-2">
                      <span className="text-[#7D7368] dark:text-[#8FA899]">Setting: </span>
                      <span className="text-[#231F1D] dark:text-[#F5EFE6]">{entry.setting}</span>
                    </p>
                  )}
                </div>
              </div>
            )}

            {entry.sources && entry.sources.length > 0 && (
              <div className="pt-2 border-t border-[#EFE7DA] dark:border-[#243B30] flex flex-wrap items-center gap-3 text-xs">
                <span className="text-[#7D7368] dark:text-[#8FA899]">Verified via:</span>
                {entry.sources.map((src, idx) => (
                  <a
                    key={idx}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#1E4D3B] dark:text-[#7CE0AD] hover:underline truncate max-w-[200px]"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{src.title}</span>
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5 text-xs text-[#6B625B] dark:text-[#9DB0A5]">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={(e) => onAskAgent(entry, e.currentTarget)}
                className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-lg bg-[#1E4D3B] hover:bg-[#173B2D] dark:bg-[#B47B2B] dark:hover:bg-[#9C6821] text-white font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A62626]"
              >
                <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ask AI Agent</span>
              </button>

              <button
                type="button"
                onClick={() => onZoom(entry)}
                className="hover:text-[#1E4D3B] dark:hover:text-[#F2C97D] underline-offset-2 hover:underline cursor-pointer py-1.5"
              >
                Zoom Photo
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onReanalyze(entry.id)}
                disabled={isReanalyzing}
                className="inline-flex items-center gap-1 hover:text-[#1E4D3B] dark:hover:text-[#F2C97D] underline-offset-2 hover:underline cursor-pointer disabled:opacity-50 py-1.5"
              >
                <RefreshCw
                  className={`w-3 h-3 ${isReanalyzing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isReanalyzing ? 'Verifying details...' : 'Re-verify'}</span>
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onDelete(entry.id)}
                className="inline-flex items-center gap-1 hover:text-[#A62626] dark:hover:text-[#F29B9B] underline-offset-2 hover:underline cursor-pointer py-1.5"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
                <span>Remove</span>
              </button>
            </div>

            {onVoteCard && (
              <div className="flex items-center gap-1.5" aria-label="Rate this details card">
                <span>Helpful?</span>
                <button
                  type="button"
                  onClick={() => handleVote('up')}
                  aria-label={`Mark ${entry.blob_name} helpful`}
                  aria-pressed={voteState === 'up'}
                  className={`p-1 rounded hover:bg-[#EFE7DA] dark:hover:bg-[#1F342A] transition-colors cursor-pointer ${
                    voteState === 'up' ? 'text-[#1E4D3B] dark:text-[#7CE0AD]' : ''
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleVote('down')}
                  aria-label={`Mark ${entry.blob_name} not helpful`}
                  aria-pressed={voteState === 'down'}
                  className={`p-1 rounded hover:bg-[#EFE7DA] dark:hover:bg-[#1F342A] transition-colors cursor-pointer ${
                    voteState === 'down' ? 'text-[#A62626] dark:text-[#F29B9B]' : ''
                  }`}
                >
                  <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.article>
  );
}
