
import React, { useState, useEffect, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { RenderParameters } from 'pdfjs-dist/types/src/display/api';
// @ts-ignore
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface PageSelectionProps {
  file: File;
  selectedPages: number[];
  onSelectionChange: (pages: number[]) => void;
}

const PageSelection: React.FC<PageSelectionProps> = ({ file, selectedPages, onSelectionChange }) => {
  const [numPages, setNumPages] = useState<number>(0);
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const processFile = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setThumbnails([]);
    setNumPages(0);

    if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        setThumbnails([url]);
        setNumPages(1);
        onSelectionChange([1]);
        setIsLoading(false);
        return;
    }

    try {
        const fileBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(fileBuffer) }).promise;
        setNumPages(pdf.numPages);

        const thumbs: string[] = [];
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const viewport = page.getViewport({ scale: 0.5 });
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            if (!context) continue;

            canvas.height = viewport.height;
            canvas.width = viewport.width;
            await page.render({ canvasContext: context, viewport } as RenderParameters).promise;
            thumbs.push(canvas.toDataURL());
        }

        setThumbnails(thumbs);
        onSelectionChange(Array.from({ length: pdf.numPages }, (_, i) => i + 1));
    } catch (e) {
        console.error("Preview failed:", e);
        setError(e instanceof Error ? `Preview failed: ${e.message}` : "Could not generate preview.");
    } finally {
        setIsLoading(false);
    }
  }, [file, onSelectionChange]);

  useEffect(() => {
    processFile();
  }, [processFile]);

  const togglePageSelection = (pageNumber: number) => {
    if (file.type.startsWith('image/')) return;
    const newSelection = selectedPages.includes(pageNumber)
      ? selectedPages.filter(p => p !== pageNumber)
      : [...selectedPages, pageNumber];
    onSelectionChange(newSelection.sort((a, b) => a - b));
  };
  
  if (file.type.startsWith('image/')) {
    return (
        <div>
            <h2 className="text-xl font-semibold text-slate-700">2. Document Preview</h2>
            <div className="mt-4 p-2 bg-slate-100 rounded-lg border flex justify-center">
                {thumbnails[0] && (
                    <img src={thumbnails[0]} alt="Uploaded product" className="max-h-48 rounded shadow-sm border" />
                )}
            </div>
        </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap justify-between items-center gap-y-2 mb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-700">2. Select Pages</h2>
          <p className="text-sm text-slate-600 mt-1">
            Choose pages for data extraction.
          </p>
        </div>
        {!isLoading && !error && numPages > 0 && (
            <div className="flex items-center gap-2">
                <button 
                    onClick={() => onSelectionChange(Array.from({ length: numPages }, (_, i) => i + 1))} 
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded shadow hover:bg-indigo-500 disabled:bg-slate-300"
                    disabled={selectedPages.length === numPages}
                >
                    Select All
                </button>
                <button 
                    onClick={() => onSelectionChange([])} 
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border rounded shadow hover:bg-slate-50 disabled:bg-slate-100"
                    disabled={selectedPages.length === 0}
                >
                    Clear All
                </button>
            </div>
        )}
      </div>

      {isLoading ? (
         <div className="flex items-center justify-center h-48 bg-slate-50 rounded-lg border border-dashed text-slate-500">
            <svg className="animate-spin h-5 w-5 mr-3" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <span>Generating previews...</span>
         </div>
      ) : error ? (
        <div className="p-4 bg-red-50 text-red-700 rounded-md border border-red-200">
          <p className="text-sm">{error}</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 max-h-60 overflow-y-auto p-3 bg-slate-100 rounded-lg border shadow-inner">
        {thumbnails.map((thumb, index) => {
            const pageNum = index + 1;
            const isSelected = selectedPages.includes(pageNum);
            return (
            <div 
                key={pageNum} 
                onClick={() => togglePageSelection(pageNum)} 
                className={`cursor-pointer group relative rounded overflow-hidden border-2 transition-all ${isSelected ? 'border-indigo-600 shadow-md ring-2 ring-indigo-200' : 'border-white hover:border-indigo-300'}`} 
            >
                <img src={thumb} alt={`Page ${pageNum}`} className="w-full h-auto" />
                <div className={`absolute inset-0 flex items-center justify-center bg-indigo-900/10 transition-opacity ${isSelected ? 'opacity-100' : 'opacity-0'}`}>
                    <div className="bg-indigo-600 text-white rounded-full p-1 ring-2 ring-white">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="4"><path d="M5 13l4 4L19 7" /></svg>
                    </div>
                </div>
                <div className="absolute bottom-0 left-0 bg-black/60 px-1.5 py-0.5 rounded-tr text-[10px] text-white font-bold">{pageNum}</div>
            </div>
            );
        })}
        </div>
      )}
    </div>
  );
};

export default PageSelection;
