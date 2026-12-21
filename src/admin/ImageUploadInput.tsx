import React, { useRef, useState } from 'react';
import { Upload, X, Image as ImageIcon, Link as LinkIcon, ZoomIn } from 'lucide-react';
import { MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS } from '../data/mediaPolicy';

interface ImageUploadInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
  helpText?: string;
}

export const ImageUploadInput: React.FC<ImageUploadInputProps> = ({
  label,
  value,
  onChange,
  placeholder = 'Choose file or paste image URL...',
  required = false,
  className = '',
  helpText,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [zoomModalOpen, setZoomModalOpen] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const processFile = (file: File) => {
    setUploadError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > MAX_IMAGE_BYTES) {
      setUploadError('Choose a PNG, JPEG or WebP image, up to 2 MiB.'); return;
    }
    if (file) {
      const reader = new FileReader();
      reader.onerror = () => setUploadError('The image could not be read.');
      reader.onload = async () => {
        if (typeof reader.result === 'string') {
          try {
            const bitmap = await createImageBitmap(file);
            const allowed = bitmap.width * bitmap.height <= MAX_IMAGE_PIXELS && bitmap.width <= 8192 && bitmap.height <= 8192;
            bitmap.close();
            if (!allowed) { setUploadError('Choose an image up to 16 megapixels and 8192 pixels per side.'); return; }
            onChange(reader.result);
          } catch { setUploadError('Choose a valid PNG, JPEG or WebP image.'); }
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleClear = () => {
    onChange('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className={`space-y-2.5 ${className}`}>
      <div className="flex items-center justify-between">
        <label className="block text-xs uppercase tracking-wider text-muted font-semibold">
          {label} {required && <span className="text-error-ink">*</span>}
        </label>
        {value && (
          <span className="text-[10px] text-jade font-bold uppercase tracking-wider flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-jade led-pulse-green"></span>
            Asset Attached
          </span>
        )}
      </div>

      {/* Hidden File Input */}
      <input
        type="file"
        ref={fileInputRef}
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Drag & Drop Dropzone Area */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative border-2 border-dashed rounded-2xl p-4 transition-all duration-200 ${
          isDragging
            ? 'border-jade bg-jade/10'
            : value
            ? 'border-outline bg-champagne/[0.02]'
            : 'border-outline hover:border-outline bg-champagne/[0.01]'
        }`}
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {/* File Picker Trigger */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-jade/10 border border-jade/40 hover:border-jade/70 hover:bg-jade/20 text-champagne font-medium text-xs uppercase tracking-wider transition-all cursor-pointer shrink-0 shadow-sm shadow-jade/10"
          >
            <Upload className="w-4 h-4 text-jade" />
            Browse File
          </button>

          {/* URL Input */}
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-muted">
              <LinkIcon className="w-3.5 h-3.5" />
            </div>
            <input
              type="text"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder}
              className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-canvas border border-outline text-champagne placeholder-muted focus:outline-none focus:border-jade text-xs font-mono transition-all"
              required={required}
            />
            {value && (
              <button
                type="button"
                onClick={handleClear}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-muted hover:text-champagne transition-colors"
                title="Clear Image"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <p className="text-[10px] text-muted mt-2 text-center sm:text-left">
          PNG, JPEG or WebP, up to 2 MiB and 16 megapixels. You can also paste an HTTPS image link.
        </p>
      </div>

      {uploadError && <p role="alert" className="text-sm text-error-ink">{uploadError}</p>}
      {helpText && <p className="text-[11px] text-muted font-light">{helpText}</p>}

      {/* Live Image Preview Thumbnail Card */}
      {value && (
        <div className="mt-2 relative inline-block group">
          <div className="p-2 rounded-2xl bg-surface border border-outline inline-flex items-center gap-3.5 shadow-sm">
            <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-canvas/60 border border-outline flex items-center justify-center shrink-0 group/img cursor-pointer"
                 onClick={() => setZoomModalOpen(true)}>
              {value.startsWith('data:') || value.startsWith('http') || value.startsWith('/') ? (
                <>
                  <img
                    src={value}
                    alt="Preview"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover/img:scale-110"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                  <div className="absolute inset-0 bg-canvas/40 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center">
                    <ZoomIn className="w-5 h-5 text-champagne" />
                  </div>
                </>
              ) : (
                <ImageIcon className="w-6 h-6 text-muted" />
              )}
            </div>

            <div className="pr-4">
              <span className="text-[10px] text-jade font-mono font-bold uppercase tracking-wider block">
                Active Source
              </span>
              <span className="text-[11px] text-muted truncate max-w-[220px] block font-mono mt-0.5">
                {value.startsWith('data:') ? 'Local File (Base64)' : value}
              </span>
              <button
                type="button"
                onClick={() => setZoomModalOpen(true)}
                className="text-[10px] text-jade hover:underline uppercase tracking-wider font-semibold mt-1 inline-flex items-center gap-1 cursor-pointer"
              >
                <ZoomIn className="w-3 h-3" /> Inspect Asset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Zoom Modal */}
      {zoomModalOpen && value && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-canvas/85 backdrop-blur-md">
          <div className="relative max-w-3xl w-full bg-surface border border-outline rounded-3xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-outline">
              <h4 className="text-xs uppercase tracking-wider font-bold text-champagne flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-jade" /> Asset Inspection: {label}
              </h4>
              <button
                type="button"
                onClick={() => setZoomModalOpen(false)}
                className="p-1.5 rounded-full bg-champagne/5 hover:bg-champagne/10 text-muted hover:text-champagne transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl overflow-hidden bg-canvas/80 max-h-[70vh] flex items-center justify-center border border-outline p-2">
              <img src={value} alt={label} className="max-h-[60vh] max-w-full object-contain rounded-xl" />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setZoomModalOpen(false)}
                className="px-6 py-2 rounded-xl bg-champagne/10 text-champagne text-xs uppercase font-medium hover:bg-champagne/20 cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

