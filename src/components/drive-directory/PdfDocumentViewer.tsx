"use client";

import React, { useState, useEffect } from 'react';
import {
  Download,
  ExternalLink,
  Loader2,
  AlertTriangle,
  Maximize2,
  Minimize2,
  FileText,
  Eye,
} from 'lucide-react';
import { fetchBlobObjectUrl, downloadFromGet } from '@/utils/driveDirectoryApi';

interface PdfDocumentViewerProps {
  url: string;
  fileName?: string;
  title?: string;
  className?: string;
}

export const PdfDocumentViewer: React.FC<PdfDocumentViewerProps> = ({
  url,
  fileName = 'document.pdf',
  title = 'PDF Document',
  className = '',
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'embed' | 'gdocs'>('embed');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const proxyPath = `/api/f2-tickets/proxy-document?url=${encodeURIComponent(url)}`;
  const downloadPath = `/api/f2-tickets/proxy-document?url=${encodeURIComponent(url)}&download=1&filename=${encodeURIComponent(fileName)}`;
  const googleDocsViewerUrl = `https://docs.google.com/viewer?url=${encodeURIComponent(url)}&embedded=true`;

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;
    const loadPdf = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setIsLoading(true);
      setError(null);
      setBlobUrl(null);
      try {
        const objUrl = await fetchBlobObjectUrl(proxyPath);
        if (cancelled) {
          window.URL.revokeObjectURL(objUrl);
          return;
        }
        createdUrl = objUrl;
        setBlobUrl(objUrl);
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load PDF document.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void loadPdf();

    return () => {
      cancelled = true;
      if (createdUrl) window.URL.revokeObjectURL(createdUrl);
    };
  }, [proxyPath]);

  return (
    <div
      className={`flex flex-col bg-slate-900 rounded-2xl overflow-hidden shadow-xl border border-slate-700 text-white ${
        isFullscreen ? 'fixed inset-4 z-50 rounded-2xl' : 'w-full h-full min-h-[520px]'
      } ${className}`}
    >
      <div className="bg-slate-800/95 border-b border-slate-700/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 bg-slate-900/80 p-0.5 rounded-xl border border-slate-700/60 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('embed')}
            className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'embed' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>In-App PDF Reader</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('gdocs')}
            className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'gdocs' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Google Docs Fallback</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void downloadFromGet(downloadPath, fileName)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open</span>
          </a>
          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 cursor-pointer"
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      <div className="flex-1 relative bg-slate-950 flex items-center justify-center">
        {isLoading ? (
          <div className="flex flex-col items-center gap-2 text-slate-300 text-xs">
            <Loader2 className="w-7 h-7 animate-spin text-blue-400" />
            <span>Loading {title}...</span>
          </div>
        ) : error && viewMode === 'embed' ? (
          <div className="text-center p-6 space-y-3 max-w-md">
            <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
            <p className="text-xs text-slate-300">{error}</p>
            <button
              type="button"
              onClick={() => setViewMode('gdocs')}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-bold cursor-pointer"
            >
              Try Google Docs Viewer
            </button>
          </div>
        ) : viewMode === 'embed' && blobUrl ? (
          <iframe src={blobUrl} title={title} className="w-full h-full min-h-[520px] border-0 bg-white" />
        ) : (
          <iframe src={googleDocsViewerUrl} title={title} className="w-full h-full min-h-[520px] border-0 bg-white" />
        )}
      </div>
    </div>
  );
};
