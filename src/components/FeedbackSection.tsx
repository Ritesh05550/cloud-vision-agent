import { useState } from 'react';
import type { FormEvent } from 'react';
import { CheckCircle2, ExternalLink, Loader2, Mail, Send, Star } from 'lucide-react';
import type { FeedbackItem } from '../types';

interface FeedbackSectionProps {
  feedbackList: FeedbackItem[];
  onSubmitFeedback: (payload: {
    senderName: string;
    rating: number;
    message: string;
  }) => Promise<void>;
}

const RECIPIENT_GMAIL = 'wellnesswizard.sreyas@gmail.com';

function GmailVisualCard({
  subject,
  body,
}: {
  subject: string;
  body: string;
}) {
  const gmailComposeUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    RECIPIENT_GMAIL
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const mailtoUrl = `mailto:${RECIPIENT_GMAIL}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;

  return (
    <div className="rounded-xl border border-[#E3DACB] dark:border-[#263E32] bg-[#F7F2EA] dark:bg-[#13221B] p-5 flex flex-col justify-between gap-4">
      <div className="space-y-4">
        {/* Visual Gmail Envelope Photo / Illustration Card */}
        <div className="rounded-xl bg-white dark:bg-[#1B2E24] border border-[#E3DACB] dark:border-[#2F4D3E] p-4 flex items-center gap-4 shadow-xs">
          <div
            className="w-16 h-16 rounded-xl bg-[#F8FAFC] dark:bg-[#111D17] border border-[#E2E8F0] dark:border-[#2A4236] flex items-center justify-center shrink-0"
            aria-label="Gmail icon visual"
          >
            {/* Authentic multi-color Gmail M envelope mark */}
            <svg width="42" height="32" viewBox="0 0 42 32" fill="none" aria-hidden="true">
              <path
                d="M3 7.5V27C3 28.6569 4.34315 30 6 30H10V15.2L3 9.7V7.5Z"
                fill="#4285F4"
              />
              <path
                d="M39 7.5V27C39 28.6569 37.6569 30 36 30H32V15.2L39 9.7V7.5Z"
                fill="#34A853"
              />
              <path
                d="M32 15.2V3.8L36.2 0.7C37.8 -0.5 40 0.6 40 2.6V8.5L32 15.2Z"
                fill="#FBBC04"
              />
              <path
                d="M10 15.2V3.8L21 12.3L32 3.8V15.2L21 23.6L10 15.2Z"
                fill="#EA4335"
              />
              <path
                d="M2 8.5V2.6C2 0.6 4.2 -0.5 5.8 0.7L10 3.8V15.2L2 8.5Z"
                fill="#C5221F"
              />
            </svg>
          </div>

          <div className="min-w-0 space-y-1">
            <p className="text-xs font-semibold text-[#5A534D] dark:text-[#A4B3AA]">
              Direct Gmail Feedback Inbox
            </p>
            <p className="text-sm font-semibold text-[#231F1D] dark:text-[#FAF7F2] break-all">
              {RECIPIENT_GMAIL}
            </p>
            <p className="text-xs text-[#6B625B] dark:text-[#9DB0A5]">
              Share how you enjoyed the AI Face Agent &amp; Christmas experience
            </p>
          </div>
        </div>

        <p className="text-xs text-[#5A534D] dark:text-[#C5BEB3] leading-relaxed">
          Your rating and feedback are recorded right below and can also be sent directly to{' '}
          <span className="font-semibold text-[#231F1D] dark:text-[#FAF7F2]">
            {RECIPIENT_GMAIL}
          </span>{' '}
          in one click.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <a
          href={gmailComposeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 py-2 px-4 text-xs font-semibold rounded-lg bg-[#1E4D3B] hover:bg-[#173B2D] dark:bg-[#B47B2B] dark:hover:bg-[#9C6821] text-white transition-colors whitespace-nowrap"
        >
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Send via Gmail</span>
        </a>
        <a
          href={mailtoUrl}
          className="inline-flex items-center gap-2 py-2 px-4 text-xs font-medium rounded-lg border border-[#D4C8B4] dark:border-[#345444] bg-white hover:bg-[#EFE7DA] dark:bg-[#17271F] dark:hover:bg-[#1F342A] text-[#231F1D] dark:text-[#F5EFE6] transition-colors whitespace-nowrap"
        >
          <Mail className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Open Mail App</span>
        </a>
      </div>
    </div>
  );
}

export function FeedbackSection({
  feedbackList,
  onSubmitFeedback,
}: FeedbackSectionProps) {
  const [senderName, setSenderName] = useState('');
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const previewSubject = `Website Experience Feedback (${rating}/5 Stars) — Face Detection Holiday App`;
  const previewBody = `Hi Team,\n\nRating: ${rating}/5 Stars\nFrom: ${
    senderName.trim() || 'Holiday Visitor'
  }\n\nExperience Feedback:\n${
    message.trim() || 'I really enjoyed interacting with the Face Detection AI Agent and festive snowfall!'
  }\n`;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!message.trim() || isSubmitting) return;
    setErrorText(null);
    setSubmittedNotice(null);
    setIsSubmitting(true);

    try {
      await onSubmitFeedback({
        senderName: senderName.trim() || 'Holiday Visitor',
        rating,
        message: message.trim(),
      });
      setSubmittedNotice(
        `Thank you! Your ${rating}-star feedback has been saved and queued for ${RECIPIENT_GMAIL}.`
      );
      setMessage('');
      setSenderName('');
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Unable to save feedback.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      id="feedback-section"
      aria-labelledby="feedback-heading"
      className="scroll-mt-32 mt-14 pt-10 border-t border-[#E3DACB] dark:border-[#243B30]"
    >
      <div className="mb-6 space-y-1.5">
        <p className="text-xs font-medium text-[#A62626] dark:text-[#F2C97D]">
          Visitor Experience &amp; Feedback
        </p>
        <h2
          id="feedback-heading"
          className="font-display text-2xl font-bold tracking-tight text-[#1E4D3B] dark:text-[#FAF7F2]"
        >
          Share Your Experience with {RECIPIENT_GMAIL}
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
        {/* Left: Visual Gmail Card */}
        <div className="md:col-span-5 flex">
          <GmailVisualCard subject={previewSubject} body={previewBody} />
        </div>

        {/* Right: Interactive Rating & Feedback Form */}
        <form
          onSubmit={handleSubmit}
          className="md:col-span-7 rounded-xl border border-[#E3DACB] dark:border-[#263E32] bg-[#FFFFFF] dark:bg-[#17271F] p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-semibold text-[#231F1D] dark:text-[#F5EFE6]">
              How enjoyable was this website?
            </span>
            <div className="flex items-center gap-1" role="group" aria-label="Experience rating">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`Rate ${star} out of 5 stars`}
                  className="p-1.5 rounded-md hover:bg-[#F7F2EA] dark:hover:bg-[#1F342A] transition-colors cursor-pointer"
                >
                  <Star
                    className={`w-5 h-5 ${
                      star <= rating
                        ? 'fill-[#D97706] text-[#D97706]'
                        : 'text-[#CFC4B2] dark:text-[#345444]'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="feedback-sender-name"
                className="block text-xs font-medium text-[#5A534D] dark:text-[#C5BEB3] mb-1"
              >
                Your Name (optional)
              </label>
              <input
                id="feedback-sender-name"
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="e.g. Alex"
                className="w-full rounded-lg border border-[#DED4C4] dark:border-[#2F4D3E] bg-[#FAF7F2] dark:bg-[#111D17] px-3.5 py-2 text-sm text-[#231F1D] dark:text-[#F5EFE6] placeholder:text-[#8C8278] focus:outline-none focus:ring-2 focus:ring-[#1E4D3B]"
              />
            </div>

            <div>
              <label
                htmlFor="feedback-message"
                className="block text-xs font-medium text-[#5A534D] dark:text-[#C5BEB3] mb-1"
              >
                Your Experience &amp; Suggestions
              </label>
              <textarea
                id="feedback-message"
                rows={3}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what you enjoyed about the AI Face Agent, snowfall, or holiday interface..."
                className="w-full rounded-lg border border-[#DED4C4] dark:border-[#2F4D3E] bg-[#FAF7F2] dark:bg-[#111D17] px-3.5 py-2 text-sm text-[#231F1D] dark:text-[#F5EFE6] placeholder:text-[#8C8278] focus:outline-none focus:ring-2 focus:ring-[#1E4D3B]"
              />
            </div>
          </div>

          {errorText && (
            <p className="text-xs text-[#A62626] dark:text-[#F29B9B]">{errorText}</p>
          )}

          {submittedNotice && (
            <div className="rounded-lg border border-[#BFD8C8] dark:border-[#2B533E] bg-[#EEF7F1] dark:bg-[#163024] px-3.5 py-2.5 text-xs text-[#1E4D3B] dark:text-[#7CE0AD] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{submittedNotice}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="submit"
              disabled={!message.trim() || isSubmitting}
              className="inline-flex items-center gap-2 py-2 px-5 text-sm font-semibold rounded-lg bg-[#A62626] hover:bg-[#8D1E1E] disabled:bg-[#C8BBAE] dark:disabled:bg-[#2A3F34] text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>Submit Feedback</span>
                </>
              )}
            </button>

            <span className="text-xs text-[#6B625B] dark:text-[#9DB0A5]">
              Recipient: {RECIPIENT_GMAIL}
            </span>
          </div>
        </form>
      </div>

      {/* Recent Community Experience Notes */}
      {feedbackList.length > 0 && (
        <div className="mt-6 space-y-3">
          <h3 className="text-xs font-semibold text-[#5A534D] dark:text-[#A4B3AA]">
            Recent Visitor Experience Notes ({feedbackList.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {feedbackList.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#E3DACB] dark:border-[#263E32] bg-[#FFFFFF] dark:bg-[#17271F] p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#231F1D] dark:text-[#FAF7F2]">
                    {item.senderName}
                  </span>
                  <span className="font-mono-tabular text-[#D97706]">
                    {'★'.repeat(item.rating)}
                    {'☆'.repeat(5 - item.rating)}
                  </span>
                </div>
                <p className="text-sm text-[#4E4742] dark:text-[#D1CBC0] leading-relaxed">
                  {item.message}
                </p>
                <p className="text-[11px] font-mono-tabular text-[#7D7368] dark:text-[#8FA899]">
                  {item.createdAt}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
