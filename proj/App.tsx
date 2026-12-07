import React, { useState, useCallback, useMemo, useRef } from 'react';
import { extractPages } from './services/geminiService';
import type { ExportFormat, PageResult, ProductDataItem } from './types';
import FileUpload from './components/FileUpload';
import ResultsDisplay from './components/ResultsDisplay';
import { Header } from './components/Header';
import { SparklesIcon } from './components/icons/SparklesIcon';
import RetailerSelection from './components/RetailerSelection';
import ZoneSelection from './components/ZoneSelection';
import PageSelection from './components/PageSelection';
import ExtractionProgress from './components/ExtractionProgress';
import ExportMenu from './components/ExportMenu';
import { buildClipboardText, buildExportBlob, downloadBlob } from './utils/exportData';

const RETAILERS = [
  'Sobeys ONT', 'Sobeys ATL', 'Foodland ONT', 'Foodland ATL', 'Sobeys WST',
  'Freshco WST', 'Freshco ONT', 'Chalo ONT', 'Chalo WST', 'Thrifty', 'IGA',
  'Foodland Coop', 'Safeway', 'Lawtons', 'Marché', 'Urban Fresh', 'Clark Hilda'
];

const ZONES = Array.from({ length: 10 }, (_, i) => `Zone ${i + 1}`);

const App: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [selectedRetailer, setSelectedRetailer] = useState<string | null>(null);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [useTextLayer, setUseTextLayer] = useState<boolean>(true);
  const [pageResults, setPageResults] = useState<PageResult[]>([]);
  // Retailer / zone used for the current results (so retrying a page matches the original run)
  const [runConfig, setRunConfig] = useState<{ retailer: string; zone: string } | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('csv');
  const [includePageColumn, setIncludePageColumn] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const isPdf = file?.type === 'application/pdf';

  const handleFileChange = (newFile: File | null) => {
    abortRef.current?.abort();
    setFile(newFile);
    setSelectedPages([]);
    setSelectedRetailer(null);
    setSelectedZone(null);
    setPageResults([]);
    setRunConfig(null);
    setError(null);
  };

  const handlePagesChange = useCallback((pages: number[]) => {
    setSelectedPages(pages);
  }, []);

  const handleRetailerSelect = (retailer: string) => {
    setSelectedRetailer(retailer);
    setSelectedZone(null);
  };

  const handleZoneSelect = (zone: string) => {
    setSelectedZone(zone);
  };

  /** Extracts the given pages one by one; results appear as each page finishes. */
  const runExtraction = useCallback(
    async (pages: number[], config: { retailer: string; zone: string }, reset: boolean) => {
      if (!file) return;

      const controller = new AbortController();
      abortRef.current = controller;

      setIsLoading(true);
      setError(null);
      setStatusMessage('Preparing extraction...');
      setRunConfig(config);
      setPageResults(prev =>
        reset
          ? pages.map(page => ({ page, status: 'pending' as const, items: [] }))
          : prev.map(r => (pages.includes(r.page) ? { page: r.page, status: 'pending' as const, items: [] } : r))
      );

      try {
        await extractPages(
          file,
          config.retailer,
          config.zone,
          pages,
          { useTextLayer: !!isPdf && useTextLayer, signal: controller.signal },
          (update) => {
            setPageResults(prev => prev.map(r => (r.page === update.page ? update : r)));
            if (update.status === 'running') {
              setStatusMessage(`Extracting page ${update.page} (${pages.indexOf(update.page) + 1} of ${pages.length})...`);
            }
          }
        );
      } catch (err) {
        console.error(err);
        setError(err instanceof Error ? err.message : 'An error occurred during extraction.');
      } finally {
        // Anything still waiting was cancelled (or never started because of a fatal error)
        setPageResults(prev =>
          prev.map(r => (r.status === 'pending' || r.status === 'running' ? { ...r, status: 'cancelled' as const } : r))
        );
        setIsLoading(false);
        setStatusMessage(null);
        abortRef.current = null;
      }
    },
    [file, isPdf, useTextLayer]
  );

  const handleSubmit = useCallback(() => {
    if (!file) {
      setError('Please upload a file.');
      return;
    }
    if (isPdf && selectedPages.length === 0) {
      setError('Please select at least one page.');
      return;
    }
    if (!selectedRetailer) {
      setError('Please select a retailer.');
      return;
    }
    if (!selectedZone) {
      setError('Please select a zone.');
      return;
    }
    const pages = isPdf ? [...selectedPages].sort((a, b) => a - b) : [1];
    runExtraction(pages, { retailer: selectedRetailer, zone: selectedZone }, true);
  }, [file, isPdf, selectedPages, selectedRetailer, selectedZone, runExtraction]);

  const handleRetryPages = useCallback((pages: number[]) => {
    if (!runConfig || pages.length === 0) return;
    runExtraction(pages, runConfig, false);
  }, [runConfig, runExtraction]);

  const handleCancel = () => abortRef.current?.abort();

  // Combine all pages (in page order) and apply the zone multiplier chosen for this run
  const extractedData = useMemo<ProductDataItem[] | null>(() => {
    if (pageResults.length === 0) return null;
    const items = [...pageResults].sort((a, b) => a.page - b.page).flatMap(r => r.items);
    const zoneNumber = runConfig ? parseInt(runConfig.zone.replace('Zone ', ''), 10) || 1 : 1;
    return zoneNumber > 1
      ? items.flatMap(item => Array.from({ length: zoneNumber }, () => ({ ...item })))
      : items;
  }, [pageResults, runConfig]);

  const hasRows = !!extractedData && extractedData.length > 0;
  const hasPageInfo = hasRows && extractedData!.some(i => i.Source_Page != null) && (pageResults.length > 1);

  const allPagesFailed =
    !isLoading && pageResults.length > 0 && pageResults.every(r => r.status === 'error');
  const displayError = error ?? (allPagesFailed ? pageResults[0].error ?? 'Extraction failed.' : null);

  const handleDownload = () => {
    if (!extractedData || extractedData.length === 0) return;
    const { blob, extension } = buildExportBlob(extractedData, exportFormat, includePageColumn && hasPageInfo);
    const baseName = (file?.name ?? 'extracted-data').replace(/\.[^.]+$/, '');
    downloadBlob(blob, `${baseName}-extracted.${extension}`);
  };

  const handleCopyData = async () => {
    if (!extractedData || extractedData.length === 0) return;
    try {
      await navigator.clipboard.writeText(
        buildClipboardText(extractedData, exportFormat, includePageColumn && hasPageInfo)
      );
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error('Failed to copy text: ', err);
    }
  };

  const isExtractionDisabled = !file || (file.type === 'application/pdf' && selectedPages.length === 0) || !selectedRetailer || !selectedZone || isLoading;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans">
      <Header />
      <main className="container mx-auto p-4 md:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col gap-6">
            <div>
              <h2 className="text-xl font-semibold text-slate-700">1. Upload Flyer or Product Image</h2>
              <p className="text-sm text-slate-600 mt-2 mb-4">
                Upload a PDF catalog or a specific product image. The AI prioritizes callout text over labels on product packaging.
              </p>
              <FileUpload onFileChange={handleFileChange} />
            </div>

            {file && (
                <PageSelection 
                    file={file} 
                    selectedPages={selectedPages}
                    onSelectionChange={handlePagesChange}
                />
            )}

            {file && (file.type !== 'application/pdf' || selectedPages.length > 0) && (
              <RetailerSelection
                retailers={RETAILERS}
                selectedRetailer={selectedRetailer}
                onSelect={handleRetailerSelect}
              />
            )}

            {selectedRetailer && (
              <ZoneSelection
                zones={ZONES}
                selectedZone={selectedZone}
                onSelect={handleZoneSelect}
              />
            )}
            
            {isPdf && (
              <label className="flex items-start gap-3 p-3 bg-indigo-50/60 border border-indigo-100 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={useTextLayer}
                  onChange={(e) => setUseTextLayer(e.target.checked)}
                  className="mt-1 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-sm text-slate-700">
                  <span className="font-semibold">Use text content of each page</span>
                  <span className="block text-slate-500">
                    Reads the text inside the PDF (banners, price callouts, product names) and sends it with every page
                    image, so values are copied exactly instead of guessed from pixels. Pages are processed one by one.
                  </span>
                </span>
              </label>
            )}

            <button
              onClick={handleSubmit}
              disabled={isExtractionDisabled}
              className="mt-auto w-full inline-flex items-center justify-center gap-2 px-6 py-3 font-semibold text-white bg-indigo-600 rounded-lg shadow-sm hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:bg-slate-400 disabled:cursor-not-allowed transition-all duration-200"
            >
              {isLoading ? (
                <>
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  {statusMessage || 'Processing...'}
                </>
              ) : (
                <>
                  <SparklesIcon className="w-5 h-5" />
                  Extract Data
                </>
              )}
            </button>
          </div>
          
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
              <h2 className="text-xl font-semibold text-slate-700">Extracted Data</h2>
              {hasRows && (
                <ExportMenu
                  format={exportFormat}
                  onFormatChange={setExportFormat}
                  includePage={includePageColumn}
                  onIncludePageChange={setIncludePageColumn}
                  hasPageInfo={hasPageInfo}
                  copySuccess={copySuccess}
                  onCopy={handleCopyData}
                  onDownload={handleDownload}
                />
              )}
            </div>
            <ExtractionProgress
              results={pageResults}
              isLoading={isLoading}
              onRetryPage={(page) => handleRetryPages([page])}
              onRetryFailed={() =>
                handleRetryPages(pageResults.filter(r => r.status === 'error' || r.status === 'cancelled').map(r => r.page))
              }
              onCancel={handleCancel}
            />
            <div className="flex-grow h-0 min-h-[400px]">
                <ResultsDisplay
                  data={extractedData}
                  isLoading={isLoading && !hasRows}
                  error={displayError}
                  statusMessage={statusMessage}
                />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
