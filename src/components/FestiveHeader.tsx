import { Maximize2, Minimize2 } from 'lucide-react';
import type { FilterMode } from '../types';

interface FestiveHeaderProps {
  filter: FilterMode;
  onFilterChange: (mode: FilterMode) => void;
  onJumpToSection: (sectionId: string) => void;
  onOpenAgent: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

const FAIRY_BULBS = [
  { cx: 40, cy: 14, color: '#D97706', delay: '0s' },
  { cx: 130, cy: 19, color: '#A62626', delay: '0.5s' },
  { cx: 220, cy: 13, color: '#2F6F52', delay: '1.1s' },
  { cx: 310, cy: 18, color: '#EAB308', delay: '1.7s' },
  { cx: 400, cy: 14, color: '#A62626', delay: '0.3s' },
  { cx: 490, cy: 19, color: '#2F6F52', delay: '0.9s' },
  { cx: 580, cy: 13, color: '#D97706', delay: '1.5s' },
  { cx: 670, cy: 18, color: '#A62626', delay: '2.1s' },
  { cx: 760, cy: 14, color: '#EAB308', delay: '0.7s' },
  { cx: 850, cy: 19, color: '#2F6F52', delay: '1.3s' },
  { cx: 940, cy: 13, color: '#D97706', delay: '1.9s' },
  { cx: 1030, cy: 18, color: '#A62626', delay: '0.4s' },
  { cx: 1120, cy: 14, color: '#EAB308', delay: '1.0s' },
  { cx: 1210, cy: 19, color: '#2F6F52', delay: '1.6s' },
];

export function FestiveHeader({
  filter,
  onFilterChange,
  onJumpToSection,
  onOpenAgent,
  isFullscreen,
  onToggleFullscreen,
}: FestiveHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E3DACB] dark:border-[#243B30] bg-[#FAF7F2]/95 dark:bg-[#111D17]/95 backdrop-blur-md shadow-xs transition-colors duration-300">
      {/* Subtle twinkling holiday fairy-light garland along the top rim */}
      <div className="w-full overflow-hidden h-6 pointer-events-none select-none" aria-hidden="true">
        <svg
          viewBox="0 0 1250 26"
          preserveAspectRatio="none"
          className="w-full h-full"
        >
          <path
            d="M0,4 Q65,22 130,18 T260,15 T390,16 T520,17 T650,15 T780,16 T910,17 T1040,15 T1170,17 L1250,6"
            fill="none"
            stroke="currentColor"
            className="text-[#CFC4B2] dark:text-[#2F4E3F]"
            strokeWidth="1.25"
          />
          {FAIRY_BULBS.map((bulb, idx) => (
            <g key={idx}>
              <circle
                cx={bulb.cx}
                cy={bulb.cy}
                r="6"
                fill={bulb.color}
                opacity="0.18"
                className="fairy-bulb"
                style={{ animationDelay: bulb.delay, transformOrigin: `${bulb.cx}px ${bulb.cy}px` }}
              />
              <circle
                cx={bulb.cx}
                cy={bulb.cy}
                r="3"
                fill={bulb.color}
                className="fairy-bulb"
                style={{ animationDelay: bulb.delay, transformOrigin: `${bulb.cx}px ${bulb.cy}px` }}
              />
            </g>
          ))}
        </svg>
      </div>

      <div className="max-w-5xl mx-auto px-6 pb-3.5 pt-1 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          className="font-display text-lg font-semibold tracking-tight text-[#1E4D3B] dark:text-[#F5EFE6] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A62626] rounded"
        >
          Cloud Vision Agent
        </a>

        {/* Zone 2: 5 concise single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5A534D] dark:text-[#C5BEB3]">
          <button
            type="button"
            onClick={() => {
              onFilterChange('all');
              onJumpToSection('gallery-section');
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              filter === 'all'
                ? 'border-[#A62626] text-[#231F1D] dark:text-[#FAF7F2]'
                : 'border-transparent hover:text-[#231F1D] dark:hover:text-[#FAF7F2]'
            }`}
          >
            All Photos
          </button>
          <button
            type="button"
            onClick={() => onJumpToSection('upload-section')}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-[#231F1D] dark:hover:text-[#FAF7F2] transition-colors cursor-pointer"
          >
            Upload
          </button>
          <button
            type="button"
            onClick={onOpenAgent}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-[#A62626] dark:hover:text-[#F2C97D] transition-colors cursor-pointer"
          >
            AI Agent
          </button>
          <button
            type="button"
            onClick={() => onJumpToSection('developer-profile')}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-[#231F1D] dark:hover:text-[#FAF7F2] transition-colors cursor-pointer"
          >
            Developer
          </button>
          <button
            type="button"
            onClick={() => onJumpToSection('feedback-section')}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-[#231F1D] dark:hover:text-[#FAF7F2] transition-colors cursor-pointer"
          >
            Feedback
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-pressed={isFullscreen}
            className="inline-flex items-center gap-2 py-2 px-4 text-xs font-semibold rounded-lg bg-[#1E4D3B] hover:bg-[#173B2D] dark:bg-[#B47B2B] dark:hover:bg-[#9C6821] text-[#FAF7F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A62626]"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Exit Full Screen</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Full Screen</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compact single-line navigation strip for smaller screens */}
      <nav
        aria-label="Quick section navigation"
        className="flex md:hidden items-center gap-4 px-6 pb-2.5 overflow-x-auto text-xs font-medium text-[#5A534D] dark:text-[#C5BEB3]"
      >
        <button
          type="button"
          onClick={() => {
            onFilterChange('all');
            onJumpToSection('gallery-section');
          }}
          className={`whitespace-nowrap shrink-0 py-0.5 border-b-2 transition-colors cursor-pointer ${
            filter === 'all'
              ? 'border-[#A62626] text-[#231F1D] dark:text-[#FAF7F2]'
              : 'border-transparent hover:text-[#231F1D] dark:hover:text-[#FAF7F2]'
          }`}
        >
          All Photos
        </button>
        <button
          type="button"
          onClick={() => onJumpToSection('upload-section')}
          className="whitespace-nowrap shrink-0 py-0.5 border-b-2 border-transparent hover:text-[#231F1D] dark:hover:text-[#FAF7F2] transition-colors cursor-pointer"
        >
          Upload
        </button>
        <button
          type="button"
          onClick={onOpenAgent}
          className="whitespace-nowrap shrink-0 py-0.5 border-b-2 border-transparent hover:text-[#A62626] dark:hover:text-[#F2C97D] transition-colors cursor-pointer"
        >
          AI Agent
        </button>
        <button
          type="button"
          onClick={() => onJumpToSection('developer-profile')}
          className="whitespace-nowrap shrink-0 py-0.5 border-b-2 border-transparent hover:text-[#231F1D] dark:hover:text-[#FAF7F2] transition-colors cursor-pointer"
        >
          Developer
        </button>
        <button
          type="button"
          onClick={() => onJumpToSection('feedback-section')}
          className="whitespace-nowrap shrink-0 py-0.5 border-b-2 border-transparent hover:text-[#231F1D] dark:hover:text-[#FAF7F2] transition-colors cursor-pointer"
        >
          Feedback
        </button>
      </nav>
    </header>
  );
}
