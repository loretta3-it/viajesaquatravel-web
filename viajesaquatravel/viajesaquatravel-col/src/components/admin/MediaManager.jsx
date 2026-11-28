import { useEffect, useRef, useState } from 'react';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  Plus,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { storage } from '../../config/firebase';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm'];
const ALLOWED_MIME_TYPES = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

// Los nombres llevan timestamp + sufijo aleatorio => son únicos e inmutables,
// por lo que es seguro cachearlos un año en el navegador/CDN (menos egress = menos costo).
const CACHE_CONTROL = 'public,max-age=31536000,immutable';

function sanitizeFilename(name = 'archivo') {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function isSvgUrl(url) {
  return /\.svg(\?|#|$)/i.test(url) || /^data:image\/svg\+xml/i.test(url);
}

function inferTypeFromUrl(url) {
  if (/\.(mp4|webm)(\?|#|$)/i.test(url)) return 'video';
  return 'image';
}

export default function MediaManager({ media = [], onChange, onUploadingChange, folder = 'media' }) {
  const fileInputRef = useRef(null);
  const [externalUrl, setExternalUrl] = useState('');
  const [externalType, setExternalType] = useState('auto');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState('');

  const items = Array.isArray(media) ? media : [];

  // Referencia siempre actualizada: evita que una subida larga (con closure viejo de `items`)
  // pise reordenamientos/eliminaciones hechos por el admin mientras subía.
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  });

  useEffect(() => {
    onUploadingChange?.(uploading);
  }, [uploading, onUploadingChange]);

  const emitChange = (nextItems) => {
    itemsRef.current = nextItems;
    if (typeof onChange === 'function') {
      onChange(nextItems);
    }
  };

  const handleFileSelect = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length === 0) return;

    setError('');
    setUploading(true);
    setUploadProgress(0);

    const failures = [];

    try {
      for (const file of files) {
        try {
          if (
            file.type === 'image/svg+xml' ||
            file.name.toLowerCase().endsWith('.svg') ||
            !ALLOWED_MIME_TYPES.includes(file.type)
          ) {
            throw new Error(
              `Formato no permitido (${file.name}). Solo se aceptan imágenes JPG, PNG, WEBP, AVIF o videos MP4/WEBM (SVG bloqueado por seguridad).`
            );
          }

          const isVideo = ALLOWED_VIDEO_TYPES.includes(file.type);
          const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
          if (file.size > maxBytes) {
            throw new Error(
              `El archivo ${file.name} supera el límite permitido (${isVideo ? '50 MB' : '10 MB'}).`
            );
          }

          const safeFolder = String(folder || 'media').replace(/^\/+|\/+$/g, '');
          const uniqueSuffix = Math.random().toString(36).slice(2, 8);
          const storagePath = `${safeFolder}/${Date.now()}-${uniqueSuffix}-${sanitizeFilename(file.name)}`;
          const storageRef = ref(storage, storagePath);

          const downloadUrl = await new Promise((resolve, reject) => {
            const task = uploadBytesResumable(storageRef, file, {
              contentType: file.type,
              cacheControl: CACHE_CONTROL,
            });

            task.on(
              'state_changed',
              (snapshot) => {
                if (snapshot.totalBytes > 0) {
                  const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
                  setUploadProgress(pct);
                }
              },
              (uploadErr) => reject(uploadErr),
              async () => {
                try {
                  const url = await getDownloadURL(task.snapshot.ref);
                  resolve(url);
                } catch (urlErr) {
                  reject(urlErr);
                }
              }
            );
          });

          // Se agrega de inmediato: si un archivo posterior falla, los ya subidos NO se pierden
          // (antes quedaban huérfanos en Storage sin aparecer en la galería).
          emitChange([
            ...itemsRef.current,
            {
              type: isVideo ? 'video' : 'image',
              url: downloadUrl,
              alt: file.name.replace(/\.[^.]+$/, ''),
            },
          ]);
        } catch (fileErr) {
          failures.push(fileErr?.message || `No se pudo subir ${file.name}.`);
        }
      }

      if (failures.length > 0) {
        setError(failures.join(' | '));
      }
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleAddExternalUrl = () => {
    setError('');
    const trimmed = externalUrl.trim();
    if (!trimmed) return;

    // El sitio se sirve por HTTPS: una URL http:// se bloquea como contenido mixto y se vería rota.
    if (!/^https:\/\//i.test(trimmed)) {
      setError('La URL externa debe comenzar con https://.');
      return;
    }

    if (isSvgUrl(trimmed)) {
      setError('Las imágenes SVG están bloqueadas por seguridad. Usa JPG, PNG, WEBP, AVIF o MP4/WEBM.');
      return;
    }

    const resolvedType = externalType === 'auto' ? inferTypeFromUrl(trimmed) : externalType;
    emitChange([
      ...itemsRef.current,
      {
        type: resolvedType,
        url: trimmed,
        alt: '',
      },
    ]);
    setExternalUrl('');
    setExternalType('auto');
  };

  const handleMove = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const next = [...itemsRef.current];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    emitChange(next);
  };

  const handleAltChange = (index, nextAlt) => {
    const next = itemsRef.current.map((item, idx) => (idx === index ? { ...item, alt: nextAlt } : item));
    emitChange(next);
  };

  const handleRemove = (index) => {
    emitChange(itemsRef.current.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">Galería Multimedia</h3>
          <p className="text-xs text-slate-400">
            El primer elemento (#1) se usa como portada. Acepta JPG, PNG, WEBP, AVIF y video MP4/WEBM.
          </p>
        </div>
        <span className="text-xs font-medium text-slate-400">
          {items.length} {items.length === 1 ? 'elemento' : 'elementos'}
        </span>
      </div>

      {/* Zona de subida a Firebase Storage */}
      <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-950/70 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
            {uploading ? (
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            ) : (
              <UploadCloud className="w-5 h-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <p className="text-sm font-medium text-white">
              {uploading ? `Subiendo archivo... ${uploadProgress}%` : 'Subir fotos o videos'}
            </p>
            <p className="text-xs text-slate-400">
              Se almacenan en Firebase Storage ({folder}/).
            </p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm"
          onChange={handleFileSelect}
          className="hidden"
        />

        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer shrink-0"
        >
          <UploadCloud className="w-4 h-4" aria-hidden="true" />
          <span>{uploading ? 'Subiendo...' : 'Seleccionar archivos'}</span>
        </button>
      </div>

      {uploading && (
        <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-[#25D366] transition-all duration-200"
            style={{ width: `${uploadProgress}%` }}
          />
        </div>
      )}

      {/* Agregar por URL externa */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Link2
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="url"
            value={externalUrl}
            onChange={(e) => setExternalUrl(e.target.value)}
            placeholder="O pega una URL externa (https://...)"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <select
          value={externalType}
          onChange={(e) => setExternalType(e.target.value)}
          aria-label="Tipo de medio externo"
          className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-medium text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value="auto">Auto</option>
          <option value="image">Imagen</option>
          <option value="video">Video</option>
        </select>

        <button
          type="button"
          onClick={handleAddExternalUrl}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Agregar URL</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Lista de elementos */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-950/40 p-6 text-center text-xs text-slate-500">
          Aún no hay imágenes ni videos cargados en esta galería.
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item, idx) => (
            <li
              key={`${item.url}-${idx}`}
              className="rounded-2xl bg-slate-950 border border-slate-800 p-3 flex flex-col sm:flex-row items-start sm:items-center gap-3"
            >
              <div className="relative w-24 h-16 rounded-xl overflow-hidden bg-slate-900 border border-slate-800 shrink-0 flex items-center justify-center">
                {item.type === 'video' ? (
                  <video
                    src={item.url}
                    preload="metadata"
                    muted
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={item.url}
                    alt={item.alt || `Vista ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                )}
                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/80 text-[10px] font-bold text-white">
                  {idx === 0 ? 'Portada' : `#${idx + 1}`}
                </span>
              </div>

              <div className="flex-1 min-w-0 w-full space-y-1.5">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  {item.type === 'video' ? (
                    <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-blue-400 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{item.url}</span>
                </div>

                <input
                  type="text"
                  value={item.alt || ''}
                  onChange={(e) => handleAltChange(idx, e.target.value)}
                  placeholder="Texto alternativo (SEO / accesibilidad)"
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, -1)}
                  title="Subir posición"
                  aria-label="Subir posición"
                  className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600 disabled:opacity-30 transition cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  onClick={() => handleMove(idx, 1)}
                  title="Bajar posición"
                  aria-label="Bajar posición"
                  className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600 disabled:opacity-30 transition cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(idx)}
                  title="Eliminar elemento"
                  aria-label="Eliminar elemento"
                  className="p-2 rounded-lg bg-rose-950/40 border border-rose-500/30 text-rose-400 hover:bg-rose-900/50 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}