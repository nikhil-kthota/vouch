import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ZoomIn, ZoomOut, RotateCw, ChevronLeft, ChevronRight, Maximize2, FileX2, Download } from 'lucide-react';
import { loadPreview } from '../../lib/previews.js';
import { Skeleton } from '../ui/misc.jsx';
import { cn } from '../../lib/utils.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

function PdfPage({ doc, pageNo, scale, rotation, width }) {
  const ref = useRef(null);
  useEffect(() => {
    let task;
    let cancelled = false;
    (async () => {
      const page = await doc.getPage(pageNo);
      if (cancelled) return;
      const base = page.getViewport({ scale: 1, rotation });
      const fit = (width - 2) / base.width;
      const viewport = page.getViewport({ scale: fit * scale * (window.devicePixelRatio || 1), rotation });
      const canvas = ref.current;
      if (!canvas) return;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = `${viewport.width / (window.devicePixelRatio || 1)}px`;
      canvas.style.height = `${viewport.height / (window.devicePixelRatio || 1)}px`;
      task = page.render({ canvasContext: canvas.getContext('2d'), viewport });
      await task.promise.catch(() => {});
    })();
    return () => { cancelled = true; task?.cancel?.(); };
  }, [doc, pageNo, scale, rotation, width]);
  return <canvas ref={ref} className="block bg-white shadow-[0_0_0_1px_rgba(86,3,173,0.15)]" />;
}

export function DocumentViewer({ invoiceId, fileName, className }) {
  const [file, setFile] = useState(undefined); // undefined = loading, null = unavailable
  const [doc, setDoc] = useState(null);
  const [url, setUrl] = useState(null);
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [width, setWidth] = useState(600);
  const boxRef = useRef(null);

  useEffect(() => {
    let alive = true;
    loadPreview(invoiceId).then((f) => alive && setFile(f));
    return () => { alive = false; };
  }, [invoiceId]);

  useEffect(() => {
    if (!file?.blob) return;
    const u = URL.createObjectURL(file.blob);
    setUrl(u);
    if (file.type === 'application/pdf' || file.blob.type === 'application/pdf') {
      file.blob.arrayBuffer().then((buf) => pdfjs.getDocument({ data: buf }).promise).then(setDoc).catch(() => setDoc(null));
    }
    return () => URL.revokeObjectURL(u);
  }, [file]);

  useEffect(() => {
    if (!boxRef.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width - 32)));
    ro.observe(boxRef.current);
    return () => ro.disconnect();
  }, [file]);

  const isPdf = file && (file.type === 'application/pdf' || file.blob?.type === 'application/pdf');
  const pages = doc?.numPages || 1;

  if (file === undefined) return <Skeleton className={cn('min-h-[480px]', className)} />;

  if (file === null) {
    return (
      <div className={cn('grid place-items-center text-center border border-dashed border-grape/30 bg-white/40 px-8 py-16 min-h-[360px]', className)}>
        <div>
          <FileX2 className="mx-auto text-lilac" size={30} strokeWidth={1.4} />
          <h3 className="mt-4 font-display text-[26px]">Preview not on this device</h3>
          <p className="mt-2 text-[14px] text-grape/70 max-w-xs mx-auto">Original files are never stored on the server. The preview is kept only in the browser that uploaded it.{fileName ? ` Find “${fileName}” in your files to compare.` : ''}</p>
        </div>
      </div>
    );
  }

  const tool = 'h-8 w-8 grid place-items-center hover:bg-mist transition-colors disabled:opacity-30';
  return (
    <div className={cn('flex flex-col border border-grape/20 bg-sage/25', className)}>
      <div className="flex items-center justify-between gap-2 px-2 h-11 border-b border-grape/20 bg-paper">
        <div className="flex items-center">
          <button type="button" className={tool} onClick={() => setScale((s) => Math.max(0.5, +(s - 0.25).toFixed(2)))} aria-label="Zoom out"><ZoomOut size={16} /></button>
          <span className="num text-[12px] w-12 text-center">{Math.round(scale * 100)}%</span>
          <button type="button" className={tool} onClick={() => setScale((s) => Math.min(4, +(s + 0.25).toFixed(2)))} aria-label="Zoom in"><ZoomIn size={16} /></button>
          <button type="button" className={tool} onClick={() => setScale(1)} aria-label="Fit width"><Maximize2 size={15} /></button>
          <button type="button" className={tool} onClick={() => setRotation((r) => (r + 90) % 360)} aria-label="Rotate"><RotateCw size={15} /></button>
        </div>
        <div className="flex items-center">
          {isPdf && pages > 1 && (
            <>
              <button type="button" className={tool} disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
              <span className="num text-[12px] px-1">{page} / {pages}</span>
              <button type="button" className={tool} disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight size={16} /></button>
            </>
          )}
          {url && <a href={url} download={file.name || 'invoice'} className={tool} aria-label="Download original"><Download size={15} /></a>}
        </div>
      </div>
      <div ref={boxRef} className="flex-1 overflow-auto p-4 min-h-[420px]">
        <div className="w-max min-w-full flex justify-center">
          {isPdf ? (
            doc ? <PdfPage doc={doc} pageNo={page} scale={scale} rotation={rotation} width={width} /> : <Skeleton className="h-[600px] w-full" />
          ) : url ? (
            <img
              src={url}
              alt={`Uploaded document ${file.name || ''}`}
              className="block bg-white shadow-[0_0_0_1px_rgba(86,3,173,0.15)] transition-transform origin-center"
              style={{ width: width * scale, maxWidth: 'none', transform: `rotate(${rotation}deg)` }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
