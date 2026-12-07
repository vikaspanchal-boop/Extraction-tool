
import { getExportHeaders, headerLabel } from '../utils/exportData';
import React from 'react';
import type { ProductDataItem } from '../types';
import { TableCellsIcon } from './icons/TableCellsIcon';

interface ResultsDisplayProps {
  data: ProductDataItem[] | null;
  isLoading: boolean;
  error: string | null;
  statusMessage?: string | null;
}

const ResultsDisplay: React.FC<ResultsDisplayProps> = ({ data, isLoading, error, statusMessage }) => {
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center text-slate-500">
        <svg className="animate-spin h-8 w-8 text-indigo-600 mb-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        <p className="font-semibold text-slate-700">{statusMessage || 'Extracting data...'}</p>
        <p className="text-sm">The AI is analyzing your document based on the product data rules.</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50 border-l-4 border-red-400 text-red-700 rounded-md">
        <h3 className="font-bold">Error</h3>
        <p>{error}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center text-slate-400 bg-slate-50 rounded-lg p-8">
        <TableCellsIcon className="w-16 h-16 mb-4" />
        <p className="font-medium">Your extracted product data will appear here.</p>
        <p className="text-sm">Upload a PDF to get started.</p>
      </div>
    );
  }
  
  if (data.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-center text-slate-500">
          <p className="font-medium">No data found.</p>
          <p className="text-sm">The AI could not find any product data in the document matching the criteria.</p>
        </div>
      )
  }

  const headers = getExportHeaders(data, data.some(item => item.Source_Page != null));

  return (
    <div className="overflow-auto h-full border border-slate-200 rounded-lg">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50 sticky top-0">
          <tr className="divide-x divide-slate-200">
            {headers.map(header => (
              <th 
                key={header} 
                scope="col" 
                className="px-4 py-3 text-left font-medium text-slate-500 uppercase tracking-wider"
              >
                {headerLabel(header)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-slate-200">
          {data.map((item, index) => (
            <tr key={index} className="divide-x divide-slate-200 hover:bg-slate-50">
              {headers.map(header => (
                 <td key={header} className="px-4 py-3 whitespace-normal text-slate-700">
                    {item[header]}
                 </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default ResultsDisplay;
