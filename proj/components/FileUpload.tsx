
import React, { useState } from 'react';
import { DocumentArrowUpIcon } from './icons/DocumentArrowUpIcon';
import { XCircleIcon } from './icons/XCircleIcon';

interface FileUploadProps {
  onFileChange: (file: File | null) => void;
}

const SUPPORTED_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/jpg"];

const FileUpload: React.FC<FileUploadProps> = ({ onFileChange }) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileSelect = (file: File | null) => {
    if (file && SUPPORTED_TYPES.includes(file.type)) {
      setSelectedFile(file);
      onFileChange(file);
    } else {
      setSelectedFile(null);
      onFileChange(null);
      if (file) alert("Unsupported file type. Please upload a PDF or Image (PNG/JPG).");
    }
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFileSelect(e.target.files[0]);
    }
  };

  const removeFile = () => {
    setSelectedFile(null);
    onFileChange(null);
  };

  if (selectedFile) {
    return (
      <div className="p-4 bg-slate-100 border border-slate-200 rounded-lg flex items-center justify-between animate-in fade-in slide-in-from-top-2 duration-300">
        <div className="flex items-center gap-3 overflow-hidden">
            <div className="bg-indigo-600 p-2 rounded text-white flex-shrink-0">
                <DocumentArrowUpIcon className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-slate-700 truncate">{selectedFile.name}</p>
        </div>
        <button onClick={removeFile} className="text-slate-400 hover:text-red-600 transition-colors p-1" title="Remove file">
          <XCircleIcon className="w-6 h-6" />
        </button>
      </div>
    );
  }

  return (
    <div
      onDrop={handleDrop}
      onDragOver={(e) => e.preventDefault()}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      className={`relative border-2 border-dashed rounded-lg p-8 text-center transition-all duration-300 ${isDragging ? 'border-indigo-600 bg-indigo-50 scale-[1.01]' : 'border-slate-300 bg-slate-50 hover:bg-slate-100 hover:border-slate-400'}`}
    >
      <DocumentArrowUpIcon className="mx-auto h-12 w-12 text-slate-400" />
      <p className="mt-4 text-sm text-slate-600">
        <span className="font-semibold text-indigo-600">Click to upload</span> or drag and drop
      </p>
      <p className="mt-1 text-xs text-slate-500">PDF or Images (PNG, JPG) supported</p>
      <input
        type="file"
        id="file-upload"
        name="file-upload"
        accept={SUPPORTED_TYPES.join(',')}
        onChange={handleInputChange}
        className="absolute top-0 left-0 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
};

export default FileUpload;
