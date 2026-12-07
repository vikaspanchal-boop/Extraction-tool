import React from 'react';
import type { PageResult, PageStatus } from '../types';

interface ExtractionProgressProps {
  results: PageResult[];
  isLoading: boolean;
  onRetryPage: (page: number) => void;
  onRetryFailed: () => void;
  onCancel: () => void;
}

const STATUS_STYLE: Record<PageStatus, string> = {
  pending: 'bg-slate-100 text-slate-500 border-slate-200',
  running: 'bg-indigo-50 text-indigo-700 border-indigo-300 animate-pulse',
  done: 'bg-green-50 text-green-700 border-green-300',
  error: 'bg-red-50 text-red-700 border-red-300 hover:bg-red-100 cursor-pointer',
  cancelled: 'bg-amber-50 text-amber-700 border-amber-300 hover:bg-amber-100 cursor-pointer',
};

const ExtractionProgress: React.FC<ExtractionProgressProps> = ({
  results, isLoading, onRetryPage, onRetryFailed, onCancel,
}) => {
  if (results.length === 0) return null;

  const total = results.length;
  const finished = results.filter(r => r.status === 'done' || r.status === 'error').length;
  const failed = results.filter(r => r.status === 'error' || r.status === 'cancelled');
  const itemCount = results.reduce((n, r) => n + r.items.length, 0);

  return (
    <div className="mb-4 p-3 bg-slate-50 border border-slate-200 rounded-lg">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-700">
          Page-by-page progress: {finished}/{total} pages · {itemCount} products
        </p>
        <div className="flex gap-2">
          {isLoading && (
            <button
              onClick={onCancel}
              className="px-3 py-1 text-xs font-semibold text-red-700 bg-white border border-red-200 rounded hover:bg-red-50"
            >
              Cancel
            </button>
          )}
          {!isLoading && failed.length > 0 && (
            <button
              onClick={onRetryFailed}
              className="px-3 py-1 text-xs font-semibold text-white bg-indigo-600 rounded hover:bg-indigo-500"
            >
              Retry {failed.length} page{failed.length > 1 ? 's' : ''}
            </button>
          )}
        </div>
      </div>

      <div className="mt-2 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-indigo-600 transition-all duration-300"
          style={{ width: `${(finished / total) * 100}%` }}
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {results.map(r => {
          const clickable = !isLoading && (r.status === 'error' || r.status === 'cancelled');
          const detail =
            r.status === 'done' ? `${r.items.length} products` :
            r.status === 'error' ? 'failed – click to retry' :
            r.status === 'cancelled' ? 'cancelled – click to retry' :
            r.status === 'running' ? 'extracting…' : 'waiting';
          const textInfo =
            r.status === 'done'
              ? r.usedText ? 'text content used' : r.textChars === undefined ? '' : 'no text layer – image only'
              : '';
          return (
            <button
              key={r.page}
              type="button"
              disabled={!clickable}
              onClick={() => onRetryPage(r.page)}
              title={[r.error, textInfo].filter(Boolean).join(' · ') || undefined}
              className={`px-2.5 py-1 text-xs font-medium border rounded-full disabled:cursor-default ${STATUS_STYLE[r.status]}`}
            >
              p.{r.page} · {detail}
              {r.status === 'done' && r.usedText && <span className="ml-1" aria-label="text content used">Aa</span>}
            </button>
          );
        })}
      </div>

      {results.some(r => r.status === 'error') && (
        <p className="mt-2 text-xs text-red-600">
          {results.find(r => r.status === 'error')?.error}
        </p>
      )}
      {results.some(r => r.usedText) && (
        <p className="mt-2 text-xs text-slate-500">
          <span className="font-semibold">Aa</span> = the page's text content (banners, prices, callouts) was sent to the AI together with the page image.
        </p>
      )}
    </div>
  );
};

export default ExtractionProgress;
