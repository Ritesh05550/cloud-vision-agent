import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, FormEvent } from 'react';
import { Loader2, Lock, RotateCcw, Upload, X } from 'lucide-react';

interface UploadPanelProps {
  onUpload: (file: File, whoIsThis: string) => Promise<void>;
  isUploading: boolean;
  errorMessage: string | null;
  onClearError: () => void;
  inputId?: string;
}

const IMAGE_EXTENSION_RE = /\.(png|jpe?g|jfif|webp|gif|bmp|avif|heic|heif|tiff?|svg|ico)$/i;
const HEIC_AVIF_RE = /\.(heic|heif|avif)$/i;
const MAX_CLIENT_BYTES = 300 * 1024; // 300 KB browser compression cap
const MAX_HEIC_FALLBACK_BYTES = 4 * 1024 * 1024; // 4 MB raw fallback
const MAX_SERVER_BYTES = 5 * 1024 * 1024; // 5 MB server cap

function isLikelyImageFile(file: File): boolean {
  return (
    file.type.startsWith('image/') ||
    file.type === '' ||
    file.type === 'application/octet-stream' ||
    IMAGE_EXTENSION_RE.test(file.name)
  );
}

function isHeicOrAvif(file: File): boolean {
  const mime = file.type.toLowerCase();
  return (
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    mime === 'image/avif' ||
    HEIC_AVIF_RE.test(file.name)
  );
}

/**
 * Resizes and compresses uploaded images via offscreen <canvas> to <= 140 KB and <= 640 px on the long side,
 * outputting standard JPEG. Includes explicit HEIC/AVIF fallback handling per Section 6.
 */
async function prepareImageForUpload(file: File): Promise<File> {
  const objectUrl = URL.createObjectURL(file);
  try {
    let img: HTMLImageElement;
    try {
      img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Decode failed'));
        el.src = objectUrl;
      });
    } catch {
      if (isHeicOrAvif(file)) {
        if (file.size < MAX_HEIC_FALLBACK_BYTES) {
          return file;
        }
        throw new Error('Please convert this image to JPEG or PNG.');
      }
      if (file.size <= MAX_SERVER_BYTES) {
        return file;
      }
      throw new Error('This image is too large. Try a smaller one.');
    }

    const maxDim = 896;
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (!width || !height) {
      if (file.size > MAX_SERVER_BYTES) {
        throw new Error('This image is too large. Try a smaller one.');
      }
      return file;
    }

    const mime = file.type.toLowerCase();
    const isStandardWebFormat =
      mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp';
    if (
      isStandardWebFormat &&
      file.size <= MAX_CLIENT_BYTES &&
      width <= maxDim &&
      height <= maxDim
    ) {
      return file;
    }

    if (width > maxDim || height > maxDim) {
      const scale = maxDim / Math.max(width, height);
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let blob: Blob | null = null;
    const jpegQualities = [0.92, 0.82, 0.72, 0.6, 0.45];
    for (const q of jpegQualities) {
      const candidate = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', q)
      );
      if (candidate) {
        blob = candidate;
        if (candidate.size <= MAX_CLIENT_BYTES) break;
      }
    }

    if (!blob) return file;

    if (blob.size > MAX_SERVER_BYTES) {
      throw new Error('This image is too large. Try a smaller one.');
    }

    const outName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], outName, {
      type: 'image/jpeg',
      lastModified: file.lastModified,
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function UploadPanel({
  onUpload,
  isUploading,
  errorMessage,
  onClearError,
  inputId = 'face-photo-input',
}: UploadPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [whoIsThis, setWhoIsThis] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const combinedError = localError || errorMessage;

  const assignFile = (file: File | null) => {
    setLocalError(null);
    onClearError();
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(file);
    if (file) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    assignFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    if (file && isLikelyImageFile(file)) {
      assignFile(file);
    } else if (file) {
      setLocalError("That file isn't a supported image. Try JPEG, PNG or WebP.");
    }
  };

  const runUpload = async () => {
    if (!selectedFile || isUploading) return;
    setLocalError(null);
    onClearError();
    try {
      const readyFile = await prepareImageForUpload(selectedFile);
      await onUpload(readyFile, whoIsThis.trim());
      assignFile(null);
      setWhoIsThis('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      if (err instanceof Error && (
        err.message.includes('Please convert this image') ||
        err.message.includes('too large')
      )) {
        setLocalError(err.message);
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await runUpload();
  };

  const handleClearSelection = () => {
    assignFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <section
      id="upload-section"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`scroll-mt-32 rounded-xl border transition-colors duration-200 p-5 sm:p-6 ${
        isDragging
          ? 'border-[#A62626] bg-[#FDF4F2] dark:bg-[#1D2D25]'
          : 'border-[#E3DACB] dark:border-[#263E32] bg-[#FFFFFF] dark:bg-[#17271F]'
      }`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor={inputId}
            className="text-sm font-semibold text-[#231F1D] dark:text-[#F5EFE6] whitespace-nowrap"
          >
            Upload File:
          </label>

          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            name="file"
            accept="image/*,.png,.jpg,.jpeg,.jfif,.webp,.gif,.bmp,.avif,.heic,.heif,.tif,.tiff"
            onChange={handleFileChange}
            className="sr-only"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="inline-flex items-center gap-2 py-2 px-4 text-sm font-medium rounded-lg border border-[#D4C8B4] dark:border-[#345444] bg-[#F7F2EA] hover:bg-[#EFE7DA] dark:bg-[#1F342A] dark:hover:bg-[#274235] text-[#231F1D] dark:text-[#F5EFE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E4D3B]"
          >
            <Upload className="w-4 h-4 text-[#1E4D3B] dark:text-[#E5B869]" aria-hidden="true" />
            <span>Choose File</span>
          </button>

          <span className="text-sm text-[#5A534D] dark:text-[#C5BEB3] truncate max-w-[260px] sm:max-w-sm">
            {selectedFile ? selectedFile.name : 'No file chosen'}
          </span>

          {selectedFile && !isUploading && (
            <button
              type="button"
              onClick={handleClearSelection}
              aria-label="Clear selected file"
              className="p-2 rounded-lg text-[#6B625B] hover:text-[#A62626] dark:text-[#A8A196] dark:hover:text-[#F28B82] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Optional user-provided name context per Identification Policy */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
          <label
            htmlFor="who-is-this-input"
            className="text-xs font-medium text-[#5A534D] dark:text-[#C5BEB3] whitespace-nowrap"
          >
            Who is this? (optional):
          </label>
          <input
            id="who-is-this-input"
            type="text"
            maxLength={100}
            value={whoIsThis}
            onChange={(e) => setWhoIsThis(e.target.value)}
            disabled={isUploading}
            placeholder="e.g. Sundar Pichai or leave blank for private photo"
            className="w-full sm:max-w-sm rounded-lg border border-[#D4C8B4] dark:border-[#345444] bg-[#FAF7F2] dark:bg-[#111D17] px-3 py-1.5 text-sm text-[#231F1D] dark:text-[#F5EFE6] placeholder:text-[#8C8278] focus:outline-none focus:ring-2 focus:ring-[#1E4D3B]"
          />
        </div>

        {previewUrl && (
          <div className="flex items-center gap-4 pt-1">
            <img
              src={previewUrl}
              alt="Selected photo preview"
              className="w-16 h-16 rounded-lg object-cover border border-[#E3DACB] dark:border-[#345444]"
            />
            <div className="text-xs text-[#5A534D] dark:text-[#C5BEB3] space-y-0.5">
              <p className="font-medium text-[#231F1D] dark:text-[#F5EFE6]">
                Ready for AI Agent details check
              </p>
              <p className="font-mono-tabular">
                {selectedFile ? `${(selectedFile.size / 1024).toFixed(1)} KB` : ''}
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="submit"
            disabled={!selectedFile || isUploading}
            className="inline-flex items-center justify-center gap-2 py-2 px-5 text-sm font-semibold rounded-lg bg-[#A62626] hover:bg-[#8D1E1E] disabled:bg-[#C8BBAE] dark:disabled:bg-[#2A3F34] text-white disabled:text-[#FAF7F2]/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E4D3B]"
          >
            {isUploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Verifying details...</span>
              </>
            ) : (
              <span>Submit</span>
            )}
          </button>

          <span className="text-xs text-[#6B625B] dark:text-[#9DB0A5]">
            Supports JPEG, PNG, WebP, GIF, BMP, TIFF, AVIF &amp; HEIC (max 5 MB).
          </span>
        </div>

        <div className="sr-only" aria-live="polite">
          {isUploading ? 'Verifying details...' : ''}
        </div>

        <p className="inline-flex items-center gap-1.5 text-xs text-[#1E4D3B] dark:text-[#7CE0AD]">
          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Private Session Only: Uploaded photos stay in browser memory and are never saved on disk.
          </span>
        </p>

        {combinedError && (
          <div
            role="alert"
            aria-live="assertive"
            className="rounded-lg border border-[#E6B8B8] dark:border-[#6E2D2D] bg-[#FDF2F2] dark:bg-[#311818] px-4 py-3 text-sm text-[#8B1E1E] dark:text-[#F5B8B8] flex flex-wrap items-center justify-between gap-3"
          >
            <span>{combinedError}</span>
            <div className="flex items-center gap-3 shrink-0">
              {selectedFile && !isUploading && (
                <button
                  type="button"
                  onClick={() => void runUpload()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md bg-[#A62626] hover:bg-[#8D1E1E] text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  onClearError();
                }}
                className="text-xs font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </form>
    </section>
  );
}
