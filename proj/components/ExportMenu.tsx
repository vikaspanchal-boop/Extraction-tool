import React from 'react';
import type { ExportFormat } from '../types';
import { EXPORT_FORMATS } from '../utils/exportData';
import { ClipboardIcon } from './icons/ClipboardIcon';
import { DownloadIcon } from './icons/DownloadIcon';

interface ExportMenuProps {
  format: ExportFormat;
  onFormatChange: (format: ExportFormat) => void;
  includePage: boolean;
  onIncludePageChange: (value: boolean) => void;
  hasPageInfo: boolean;
  copySuccess: boolean;
  onCopy: () => void;
  onDownload: () => void;
}

const ExportMenu: React.FC<ExportMenuProps> = ({
  format, onFormatChange, includePage, onIncludePageChange, hasPageInfo, copySuccess, onCopy, onDownload,
}) => (
  <div className="flex flex-wrap items-center justify-end gap-2">
    <label className="flex items-center gap-2 text-sm text-slate-600">
      <span className="font-medium">File type</span>
      <select
        value={format}
        onChange={(e) => onFormatChange(e.target.value as ExportFormat)}
        className="px-2 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
        aria-label="Export file type"
      >
        {EXPORT_FORMATS.map(f => (
          <option key={f.value} value={f.value}>{f.label}</option>
        ))}
      </select>
    </label>

    {hasPageInfo && (
      <label className="flex items-center gap-1.5 text-xs text-slate-600">
        <input
          type="checkbox"
          checked={includePage}
          onChange={(e) => onIncludePageChange(e.target.checked)}
          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
        />
        Include page column
      </label>
    )}

    <button
      onClick={onCopy}
      className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg focus:outline-none focus:ring-2 focus:ring-offset-2 transition-all duration-200 ${
        copySuccess
          ? 'bg-green-100 text-green-700 focus:ring-green-500'
          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 focus:ring-slate-500'
      }`}
      title={format === 'xlsx' ? 'Copies tab-separated cells that paste straight into Excel / Sheets' : undefined}
    >
      <ClipboardIcon className="w-4 h-4" />
      {copySuccess ? 'Copied!' : 'Copy Data'}
    </button>
    <button
      onClick={onDownload}
      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-indigo-600 bg-indigo-100 rounded-lg hover:bg-indigo-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-all duration-200"
    >
      <DownloadIcon className="w-4 h-4" />
      Download
    </button>
  </div>
);

export default ExportMenu;
