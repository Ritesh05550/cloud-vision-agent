import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Code2, Expand, ExternalLink, X } from 'lucide-react';

const LINKEDIN_URL =
  'https://www.linkedin.com/in/korthiwada-ritesh-kumar-664067393?utm_source=share_via&utm_content=profile&utm_medium=member_android';

type LightboxTarget = 'portrait' | 'badge' | null;

function LinkedInMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="24" height="24" rx="5" fill="#0A66C2" />
      <circle cx="7.2" cy="7.4" r="1.45" fill="#FFFFFF" />
      <rect x="6" y="10.2" width="2.4" height="7.8" rx="0.4" fill="#FFFFFF" />
      <path
        d="M10.4 10.2H12.7V11.3C13.15 10.55 14.05 9.95 15.3 9.95C17.4 9.95 18.4 11.2 18.4 13.5V18H16V13.9C16 12.7 15.55 12.05 14.55 12.05C13.5 12.05 12.8 12.8 12.8 14V18H10.4V10.2Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function DeveloperProfileSection() {
  const [zoomTarget, setZoomTarget] = useState<LightboxTarget>(null);

  useEffect(() => {
    if (!zoomTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setZoomTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomTarget]);

  return (
    <section
      id="developer-profile"
      aria-labelledby="developer-profile-heading"
      className="scroll-mt-32 mt-14 pt-10 border-t border-[#E3DACB] dark:border-[#243B30]"
    >
      <div className="mb-6 space-y-1.5">
        <p className="text-xs font-medium text-[#A62626] dark:text-[#F2C97D]">
          Creator Credit &amp; Cloud Certification
        </p>
        <h2
          id="developer-profile-heading"
          className="font-display text-2xl font-bold tracking-tight text-[#1E4D3B] dark:text-[#FAF7F2]"
        >
          Developed by Korthiwada Ritesh Kumar
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
        {/* Developer Portrait, Bio & Click-to-Inspect Profile Card */}
        <div className="md:col-span-7 rounded-xl border border-[#E3DACB] dark:border-[#263E32] bg-[#FFFFFF] dark:bg-[#17271F] p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <button
            type="button"
            onClick={() => setZoomTarget('portrait')}
            aria-label="Click to view Korthiwada Ritesh Kumar's developer portrait closely"
            className="group relative w-28 h-28 sm:w-32 sm:h-32 rounded-xl overflow-hidden border border-[#DED4C4] dark:border-[#345444] bg-[#F2ECE1] dark:bg-[#111D17] shrink-0 cursor-zoom-in transition-transform duration-200 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E4D3B]"
          >
            <img
              src="/assets/aistudio/Google_Cloud_Neon_Campus_Portrait_d80cef93.png"
              alt="Developer portrait of Korthiwada Ritesh Kumar at Google Cloud campus"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <span
              aria-hidden="true"
              className="absolute bottom-2 right-2 p-1.5 rounded-md bg-[#111D17]/80 text-[#FAF7F2] opacity-85 group-hover:opacity-100 transition-opacity"
            >
              <Expand className="w-3.5 h-3.5" />
            </span>
          </button>

          <div className="space-y-2.5 min-w-0 flex-1">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#231F1D] dark:text-[#FAF7F2]">
                Korthiwada Ritesh Kumar
              </h3>
              <p className="text-xs text-[#5A534D] dark:text-[#A4B3AA]">
                Cloud &amp; AI Application Developer · Google Cloud Vision &amp; Gemini Agent Builder
              </p>
            </div>

            <p className="text-sm text-[#4E4742] dark:text-[#D1CBC0] leading-relaxed">
              Engineered this interactive Face &amp; Person Recognition AI Agent experience—combining
              ephemeral privacy-first verification, multimodal joy &amp; identity insights, and
              festive real-time snowfall interactivity.
            </p>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[#1E4D3B] dark:text-[#7CE0AD] pt-0.5">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Code2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Full-Stack AI Integration</span>
              </span>
              <span aria-hidden="true" className="text-[#CFC4B2] dark:text-[#345444]">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>App Engine &amp; Vision Workflow</span>
              </span>
            </div>

            {/* Interactive Actions: View Closely + LinkedIn Profile Visual Card */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
              <button
                type="button"
                onClick={() => setZoomTarget('portrait')}
                className="inline-flex items-center gap-1.5 py-1.5 px-3 text-xs font-semibold rounded-lg bg-[#1E4D3B] hover:bg-[#173B2D] dark:bg-[#B47B2B] dark:hover:bg-[#9C6821] text-white transition-colors cursor-pointer"
              >
                <Expand className="w-3.5 h-3.5" aria-hidden="true" />
                <span>View Developer Photo</span>
              </button>

              <a
                href={LINKEDIN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 py-1.5 px-3 text-xs font-semibold rounded-lg border border-[#BDD6F2] dark:border-[#224A75] bg-[#F2F7FD] hover:bg-[#E4EFFB] dark:bg-[#12263A] dark:hover:bg-[#18334E] text-[#0A66C2] dark:text-[#7CC0FF] transition-colors"
              >
                <LinkedInMark size={16} />
                <span>LinkedIn Profile</span>
                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        {/* Right Column: Earned Certification Badge + Visual LinkedIn Showcase Card */}
        <div className="md:col-span-5 flex flex-col gap-4">
          <div className="rounded-xl border border-[#E3DACB] dark:border-[#263E32] bg-[#FFFFFF] dark:bg-[#17271F] p-5 flex items-center gap-4 flex-1">
            <button
              type="button"
              onClick={() => setZoomTarget('badge')}
              aria-label="Click to inspect Arcade Adventure: App Deployment certification badge closely"
              className="group relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden border border-[#DED4C4] dark:border-[#345444] bg-[#141A24] p-1.5 shrink-0 flex items-center justify-center cursor-zoom-in transition-transform duration-200 hover:scale-[1.03]"
            >
              <img
                src="/assets/aistudio/image_e434fb04.png"
                alt="Google Skills Arcade Adventure: App Deployment certification badge"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain rounded-lg"
              />
            </button>

            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A6319] dark:text-[#F2C97D]">
                <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Earned Certification Badge</span>
              </div>
              <h3 className="font-display text-base font-semibold text-[#231F1D] dark:text-[#FAF7F2] leading-snug">
                Arcade Adventure: App Deployment
              </h3>
              <p className="text-xs text-[#5A534D] dark:text-[#A4B3AA]">
                Google Cloud Skills Arcade · December 2026
              </p>
            </div>
          </div>

          {/* Dedicated LinkedIn Showcase Card */}
          <a
            href={LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group rounded-xl border border-[#CFE0F5] dark:border-[#254A73] bg-[#F7FAFE] hover:bg-[#EDF4FC] dark:bg-[#132538] dark:hover:bg-[#193047] p-4 flex items-center justify-between gap-4 transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#0D1A28] border border-[#D7E6F7] dark:border-[#274B70] flex items-center justify-center shrink-0 shadow-xs">
                <LinkedInMark size={26} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0A66C2] dark:text-[#7CC0FF]">
                  Connect on LinkedIn
                </p>
                <p className="text-sm font-semibold text-[#231F1D] dark:text-[#FAF7F2] truncate">
                  Korthiwada Ritesh Kumar
                </p>
                <p className="text-[11px] text-[#5A534D] dark:text-[#A4B3AA] truncate">
                  View full developer profile &amp; credentials
                </p>
              </div>
            </div>
            <ExternalLink
              className="w-4 h-4 text-[#0A66C2] dark:text-[#7CC0FF] shrink-0 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </a>
        </div>
      </div>

      {/* Creative & AI Inspiration Spotlight */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#E3DACB] dark:border-[#263E32] bg-[#FFFFFF] dark:bg-[#17271F] p-5 space-y-2">
          <p className="text-xs font-semibold text-[#1E4D3B] dark:text-[#7CE0AD]">
            Inspired by AI Tech Mentor · Mr. Vaibhav Sisinty
          </p>
          <p className="text-sm text-[#3F3A36] dark:text-[#DFD7CA] leading-relaxed">
            Built with the practical, builder-first AI spirit championed by{' '}
            <span className="font-semibold text-[#231F1D] dark:text-[#FAF7F2]">
              Mr. Vaibhav Sisinty
            </span>
            —turning powerful multimodal AI workflows into a fast, approachable everyday tool anyone
            can test and enjoy in seconds.
          </p>
        </div>

        <div className="rounded-xl border border-[#E3DACB] dark:border-[#263E32] bg-[#FFFFFF] dark:bg-[#17271F] p-5 space-y-2">
          <p className="text-xs font-semibold text-[#A62626] dark:text-[#F2C97D]">
            Inspired by Cinema &amp; Leadership · C. Joseph Vijay (Thalapathy)
          </p>
          <p className="text-sm text-[#3F3A36] dark:text-[#DFD7CA] leading-relaxed">
            Driven by the timeless charisma, quiet humility, and unstoppable dedication of{' '}
            <span className="font-semibold text-[#231F1D] dark:text-[#FAF7F2]">
              C. Joseph Vijay Thalapathy
            </span>
            —reminding us that great technology should spark joy, celebrate people warmly, and make
            every visitor feel right at home.
          </p>
        </div>
      </div>

      {/* Interactive Close-Up Developer Profile & Badge Modal */}
      {zoomTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Korthiwada Ritesh Kumar Developer Profile Close-Up"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C1611]/90 backdrop-blur-md p-4 sm:p-8"
          onClick={() => setZoomTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-[#2F4D3E] bg-[#14231B] text-[#FAF7F2] overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#253D31]">
              <div className="min-w-0">
                <h3 className="font-display text-base sm:text-lg font-semibold truncate">
                  Korthiwada Ritesh Kumar — Developer Profile
                </h3>
                <p className="text-xs text-[#A4B3AA] truncate">
                  {zoomTarget === 'portrait'
                    ? 'Google Cloud Neon Campus Portrait'
                    : 'Arcade Adventure: App Deployment Certification'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setZoomTarget(null)}
                aria-label="Close developer profile viewer"
                className="p-2 rounded-lg bg-[#1F3429] hover:bg-[#A62626] text-[#FAF7F2] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#0B1410] flex items-center justify-center p-5 max-h-[64vh]">
              <img
                src={
                  zoomTarget === 'portrait'
                    ? '/assets/aistudio/Google_Cloud_Neon_Campus_Portrait_d80cef93.png'
                    : '/assets/aistudio/image_e434fb04.png'
                }
                alt={
                  zoomTarget === 'portrait'
                    ? 'Close-up portrait of developer Korthiwada Ritesh Kumar'
                    : 'Close-up of Arcade Adventure: App Deployment badge'
                }
                referrerPolicy="no-referrer"
                className="max-h-[54vh] max-w-full object-contain rounded-xl"
              />
            </div>

            <div className="px-5 py-4 border-t border-[#253D31] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoomTarget('portrait')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    zoomTarget === 'portrait'
                      ? 'bg-[#B47B2B] text-white'
                      : 'bg-[#1F3429] text-[#DFD7CA] hover:bg-[#274235]'
                  }`}
                >
                  Developer Portrait
                </button>
                <button
                  type="button"
                  onClick={() => setZoomTarget('badge')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    zoomTarget === 'badge'
                      ? 'bg-[#B47B2B] text-white'
                      : 'bg-[#1F3429] text-[#DFD7CA] hover:bg-[#274235]'
                  }`}
                >
                  Arcade Badge
                </button>
              </div>

              <a
                href={LINKEDIN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 py-1.5 px-3.5 text-xs font-semibold rounded-lg bg-[#0A66C2] hover:bg-[#084F97] text-white transition-colors"
              >
                <LinkedInMark size={15} />
                <span>Open LinkedIn Profile</span>
                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
