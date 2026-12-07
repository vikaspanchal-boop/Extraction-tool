import type { PageResult, ProductDataItem } from "../types";
import * as pdfjsLib from 'pdfjs-dist';
import { RenderParameters } from "pdfjs-dist/types/src/display/api";
// @ts-ignore
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';

// Set worker source for pdf.js. This is required for it to work in a web environment.
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

type ImagePart = { inlineData: { data: string; mimeType: string } };

/** A page needs at least this many characters of embedded text before we trust its text layer. */
const MIN_TEXT_CHARS = 30;
/** Keeps the prompt size sane for very text-heavy pages. */
const MAX_TEXT_CHARS = 30000;
const RETRY_DELAYS_MS = [3000, 8000];

/**
 * Renders a single PDF page into an optimized, high-clarity JPEG image part.
 * ~2000px on the longest side keeps small text, prices and disclaimers sharp
 * while keeping the payload small.
 */
const renderPdfPageToImagePart = async (page: pdfjsLib.PDFPageProxy): Promise<ImagePart | null> => {
  const unscaledViewport = page.getViewport({ scale: 1.0 });
  const maxDim = Math.max(unscaledViewport.width, unscaledViewport.height);
  const optimalScale = Math.min(2.5, Math.max(1.4, 2000 / maxDim));
  const viewport = page.getViewport({ scale: optimalScale });

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return null;

  canvas.height = viewport.height;
  canvas.width = viewport.width;

  await page.render({ canvasContext: context, viewport } as RenderParameters).promise;

  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  const base64Data = dataUrl.split(',')[1];

  canvas.width = 0;
  canvas.height = 0;

  return { inlineData: { data: base64Data, mimeType: 'image/jpeg' } };
};

interface TextFragment { x: number; y: number; size: number; width: number; str: string }
interface TextSegment { x: number; y: number; size: number; str: string }

/**
 * Reads the text embedded in a PDF page (banners, price callouts, product names, disclaimers)
 * and rebuilds it as positioned lines:  [x12 y34 s24] $4.99
 *   x / y = position in % from the page's top-left, s = font size.
 * Big font sizes are usually price banners / callouts; the AI uses the positions to
 * attach each piece of text to the right product.
 */
const extractPageText = async (page: pdfjsLib.PDFPageProxy): Promise<{ text: string; chars: number }> => {
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();

  const frags: TextFragment[] = [];
  for (const item of content.items) {
    if (!('str' in item) || !item.str || !item.str.trim()) continue;
    const t = item.transform as number[];
    const size = Math.hypot(t[0], t[1]) || item.height || 10;
    const [vx, vy] = viewport.convertToViewportPoint(t[4], t[5]);
    frags.push({ x: vx, y: vy, size, width: item.width, str: item.str });
  }

  // 1) group fragments into visual lines (same baseline)
  frags.sort((p, q) => p.y - q.y || p.x - q.x);
  const lines: TextFragment[][] = [];
  for (const f of frags) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(f.y - last[0].y) <= Math.max(last[0].size, f.size) * 0.5) {
      last.push(f);
    } else {
      lines.push([f]);
    }
  }

  // 2) inside a line, join neighbours; start a new segment on a big horizontal gap (next column/product)
  const segments: TextSegment[] = [];
  for (const line of lines) {
    line.sort((p, q) => p.x - q.x);
    let cur: TextSegment | null = null;
    let prevEnd = 0;
    for (const f of line) {
      if (cur) {
        const biggest = Math.max(cur.size, f.size);
        const gap = f.x - prevEnd;
        if (gap <= biggest * 2.5) {
          // Big "4" + small raised "99" must not collapse into "499": always separate when sizes differ a lot.
          const sizeJump = Math.max(cur.size, f.size) / Math.min(cur.size, f.size) > 1.5;
          cur.str += (sizeJump || gap > biggest * 0.15 ? ' ' : '') + f.str;
          cur.size = biggest;
          prevEnd = f.x + f.width;
          continue;
        }
      }
      cur = { x: f.x, y: f.y, size: f.size, str: f.str };
      segments.push(cur);
      prevEnd = f.x + f.width;
    }
  }

  // 3) format, de-duplicate overlapping duplicates (shadows / double-printed text), cap the size
  const seen = new Set<string>();
  const out: string[] = [];
  let chars = 0;
  let total = 0;
  for (const s of segments) {
    const str = s.str.replace(/\s+/g, ' ').trim();
    if (!str) continue;
    const xp = Math.round((s.x / viewport.width) * 100);
    const yp = Math.round((s.y / viewport.height) * 100);
    const key = `${str}|${xp}|${yp}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const line = `[x${xp} y${yp} s${Math.round(s.size)}] ${str}`;
    chars += str.length;
    if (total + line.length > MAX_TEXT_CHARS) break;
    total += line.length + 1;
    out.push(line);
  }

  return { text: out.join('\n'), chars };
};

/**
 * Optimizes an uploaded image file (resizing if needed) to keep payload sizes small.
 */
const convertImageToOptimizedPart = async (file: File): Promise<ImagePart> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 2048;
      let width = img.width;
      let height = img.height;

      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not create canvas rendering context.'));
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const base64Data = dataUrl.split(',')[1];

      canvas.width = 0;
      canvas.height = 0;

      resolve({ inlineData: { data: base64Data, mimeType: 'image/jpeg' } });
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image for extraction.'));
    };

    img.src = url;
  });
};

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    }, { once: true });
  });

/**
 * Sends ONE extraction request (one page). Retries automatically on rate limits / overload.
 */
const requestExtraction = async (
  parts: ImagePart[],
  retailer: string,
  zone: string,
  pageNumber: number,
  pageText: string | undefined,
  signal?: AbortSignal
): Promise<ProductDataItem[]> => {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageParts: parts, retailer, zone, pageNumber, pageText }),
      signal,
    });

    if (response.ok) {
      const payload = await response.json();
      if (!payload.data || !Array.isArray(payload.data)) {
        throw new Error('Invalid response format received from extraction service.');
      }
      return payload.data;
    }

    const retryable = response.status === 429 || response.status === 503;
    if (retryable && attempt < RETRY_DELAYS_MS.length) {
      await sleep(RETRY_DELAYS_MS[attempt], signal);
      continue;
    }

    let errorMsg = `Server extraction failed (HTTP ${response.status})`;
    try {
      const errorData = await response.json();
      if (errorData?.error) errorMsg = errorData.error;
    } catch {
      // ignore
    }
    throw new Error(errorMsg);
  }
};

export interface ExtractOptions {
  /** Send each PDF page's embedded text (banners / callouts / prices) along with its image. */
  useTextLayer: boolean;
  signal?: AbortSignal;
}

/**
 * Extracts the chosen pages ONE BY ONE. Every page is reported through `onPageUpdate`
 * (running -> done / error) so the UI can show results as they arrive. A failing page
 * never stops the other pages.
 */
export const extractPages = async (
  file: File,
  retailer: string,
  zone: string,
  pages: number[],
  options: ExtractOptions,
  onPageUpdate: (result: PageResult) => void
): Promise<void> => {
  const { signal, useTextLayer } = options;
  const isPdf = file.type === 'application/pdf';
  const isImage = file.type.startsWith('image/');

  if (!isPdf && !isImage) {
    throw new Error('Unsupported file type. Please provide a PDF or image file.');
  }

  let pdf: pdfjsLib.PDFDocumentProxy | null = null;
  let imagePart: ImagePart | null = null;

  try {
    let validPages = pages;
    if (isPdf) {
      const fileBuffer = await file.arrayBuffer();
      pdf = await pdfjsLib.getDocument({ data: new Uint8Array(fileBuffer) }).promise;
      const numPages = pdf.numPages;
      validPages = pages.filter((p) => p >= 1 && p <= numPages);
      if (validPages.length === 0) {
        throw new Error('Selected pages are outside the PDF document bounds.');
      }
    } else {
      validPages = [1];
    }

    for (const pageNum of validPages) {
      if (signal?.aborted) return;
      onPageUpdate({ page: pageNum, status: 'running', items: [] });

      try {
        let part: ImagePart | null;
        let text: string | undefined;
        let textChars: number | undefined;

        if (pdf) {
          const pdfPage = await pdf.getPage(pageNum);
          part = await renderPdfPageToImagePart(pdfPage);
          if (useTextLayer) {
            const t = await extractPageText(pdfPage);
            textChars = t.chars;
            if (t.chars >= MIN_TEXT_CHARS) text = t.text;
          }
          pdfPage.cleanup();
        } else {
          imagePart = imagePart ?? (await convertImageToOptimizedPart(file));
          part = imagePart;
        }

        if (!part) throw new Error('Could not render this page.');

        const extracted = await requestExtraction([part], retailer, zone, pageNum, text, signal);
        // Safety net: "Digital Exclusive" (load-to-get) offers are never extracted.
        const items = extracted.filter(
          (item) => !/digital\s*exclusive|load\s*it\s*to\s*get\s*it/i.test(JSON.stringify(item))
        ).filter(
          // Products with no price, offer or sales story are never extracted.
          (item) => [item.Current_Price, item.Original_Price, item.Price_Main_Display, item.Sales_Story].some((v) => !!String(v ?? '').trim())
        );
        onPageUpdate({
          page: pageNum,
          status: 'done',
          items: items.map((item) => ({ ...item, Source_Page: pageNum })),
          textChars,
          usedText: !!text,
        });
      } catch (err) {
        if (signal?.aborted) return;
        onPageUpdate({
          page: pageNum,
          status: 'error',
          items: [],
          error: err instanceof Error ? err.message : 'Extraction failed for this page.',
        });
      }
    }
  } finally {
    pdf?.destroy();
  }
};
