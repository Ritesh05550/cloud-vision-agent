const DEFAULT_FETCH_TIMEOUT_MS = 20000;

export interface ApiFetchOptions {
  timeoutMs?: number;
  retries?: number;
  fallbackMessage?: string;
}

function mapStatusToFriendlyError(status: number, fallback: string): string {
  if (status === 400 || status === 415) {
    return "That file isn't a supported image. Try JPEG, PNG or WebP.";
  }
  if (status === 413) {
    return 'This image is too large. Try a smaller one.';
  }
  if (status === 429) {
    return "You're going a little fast. Please wait a few seconds.";
  }
  return fallback;
}

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Connection lost. Check your network and retry.'));
    reader.readAsDataURL(file);
  });
}

export async function apiFetchJson<T>(
  input: RequestInfo | URL,
  init?: RequestInit,
  options: ApiFetchOptions = {}
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const retries = options.retries ?? 2;
  const fallback =
    options.fallbackMessage ??
    "We couldn't verify this photo right now. Please try again in a moment.";

  let lastErr: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(input, {
        ...init,
        signal: controller.signal,
      });

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        throw new Error(mapStatusToFriendlyError(response.status, fallback));
      }

      const rawText = await response.text();
      let payload: Record<string, unknown>;
      try {
        payload = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        throw new Error(mapStatusToFriendlyError(response.status, fallback));
      }

      if (!response.ok) {
        const serverMsg =
          (typeof payload.details === 'string' && payload.details.trim()) ||
          (typeof payload.error === 'string' && payload.error.trim()) ||
          mapStatusToFriendlyError(response.status, fallback);

        if (response.status === 503 && attempt < retries && attempt < 1) {
          await new Promise((resolve) => setTimeout(resolve, 900));
          continue;
        }
        throw new Error(serverMsg);
      }

      return payload as T;
    } catch (err) {
      lastErr = err;
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (isAbort) {
        throw new Error(fallback);
      }
      // Retry only on transient network drops, warming the proxy connection first
      const isNetworkDrop = err instanceof TypeError;
      if (!isNetworkDrop || attempt === retries) {
        throw err;
      }
      await fetch('/api/health', { cache: 'no-store' }).catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 650 * (attempt + 1)));
    } finally {
      window.clearTimeout(timer);
    }
  }

  throw lastErr;
}

export function formatFriendlyUiError(
  err: unknown,
  fallback = "We couldn't verify this photo right now. Please try again in a moment."
): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('err_network') ||
    lower.includes('connection lost')
  ) {
    return 'Connection lost. Check your network and retry.';
  }

  if (
    lower.includes('too large') ||
    lower.includes('413') ||
    lower.includes('entity.too.large')
  ) {
    return 'This image is too large. Try a smaller one.';
  }

  if (
    lower.includes('going a little fast') ||
    lower.includes('rate limit') ||
    lower.includes('429')
  ) {
    return "You're going a little fast. Please wait a few seconds.";
  }

  if (
    lower.includes("isn't a supported image") ||
    lower.includes('unsupported') ||
    lower.includes('magic') ||
    lower.includes('please convert this image')
  ) {
    return raw.includes('Please convert this image')
      ? 'Please convert this image to JPEG or PNG.'
      : "That file isn't a supported image. Try JPEG, PNG or WebP.";
  }

  if (
    !raw.trim() ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('quota') ||
    lower.includes('resource_exhausted') ||
    lower.includes('api_key') ||
    lower.includes('gemini_api_key') ||
    lower.includes('permission_denied')
  ) {
    return fallback;
  }

  if (raw.trim().startsWith('{') || lower.includes('<!doctype') || lower.includes('<html')) {
    return fallback;
  }

  return raw;
}
