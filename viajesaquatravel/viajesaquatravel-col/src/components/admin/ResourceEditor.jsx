import { useRef, useState } from 'react';
import {
  Timestamp,
  collection,
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { AlertCircle, Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import { db } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { BUSINESS_LINES, validateDocument } from '../../schemas/collections';
import { parsePrice } from '../../utils/price';
import MediaManager from './MediaManager';

const BUSINESS_LINE_LABELS = {
  volume: 'Caribe Todo Incluido (volume)',
  local: 'Escapadas por Colombia (local)',
  southAmerica: 'Suramérica (southAmerica)',
  margin: 'Destinos Bucket List (margin)',
};

function slugifyId(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function arrayToMultiline(arr) {
  return Array.isArray(arr) ? arr.join('\n') : '';
}

function multilineToArray(text) {
  return String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function toDateInputValue(value) {
  if (!value) return '';
  const dateObj = typeof value?.toDate === 'function' ? value.toDate() : new Date(value);
  if (Number.isNaN(dateObj.getTime())) return '';
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Parseo tolerante al formato colombiano ("8.690", "1.999.000", "2.346,50").
// Devuelve { ok, value }: un texto no vacío que no se puede interpretar es un ERROR,
// no un "A consultar" silencioso (antes "1.999.000" terminaba guardado como null).
function parsePriceInput(raw) {
  const text = String(raw ?? '').trim();
  if (text === '') return { ok: true, value: null };
  const parsed = parsePrice(text);
  if (parsed.price === null) return { ok: false, value: null };
  return { ok: true, value: parsed.price };
}

function buildInitialForm(collectionName, initialData) {
  const data = initialData || {};
  return {
    id: data.id || '',
    title: data.title || '',
    destination: data.destination || '',
    duration: data.duration || '',
    businessLine: data.businessLine || 'volume',
    price: data.price !== undefined && data.price !== null ? String(data.price) : '',
    originalPrice:
      data.originalPrice !== undefined && data.originalPrice !== null
        ? String(data.originalPrice)
        : '',
    priceLabel: data.priceLabel || '',
    currency: data.currency || 'COP',
    status: data.status || 'draft',
    isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
    sortOrder: data.sortOrder !== undefined ? String(data.sortOrder) : '1',
    media: Array.isArray(data.media) ? data.media : [],
    summary: data.summary || '',
    description: data.description || '',
    featuresText: arrayToMultiline(data.features),
    includesText: arrayToMultiline(data.includes),
    notIncludesText: arrayToMultiline(data.notIncludes),
    importantNotesText: arrayToMultiline(data.importantNotes),
    whatsappMessage: data.whatsappMessage || '',
    // Offers
    campaignTag: data.campaignTag || 'Black Days',
    validFrom: toDateInputValue(data.validFrom),
    validUntil: toDateInputValue(data.validUntil),
    // AquaWoman
    retreatTheme: data.retreatTheme || '',
    spotsLabel: data.spotsLabel || '',
    itinerary: Array.isArray(data.itinerary) ? data.itinerary : [],
    // Services
    icon: data.icon || 'visa',
    ctaLabel: data.ctaLabel || (collectionName === 'banners' ? 'Ver Detalles / Cotizar' : 'Solicitar asesoría'),
    // Banners
    ctaType: data.ctaType || 'product',
    ctaTarget: data.ctaTarget || '',
    priceHint: data.priceHint || '',
  };
}

export default function ResourceEditor({ collectionName, initialData = null, onClose, onSaved }) {
  const { currentUser } = useAuth();
  const isEdit = Boolean(initialData?.id);
  const [form, setForm] = useState(() => buildInitialForm(collectionName, initialData));
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [errors, setErrors] = useState([]);
  const initialSnapshotRef = useRef(JSON.stringify(form));

  const requestClose = () => {
    if (saving) return;
    if (uploadingMedia) {
      setErrors(['Hay una subida en curso. Espera a que termine antes de cerrar.']);
      return;
    }
    const isDirty = JSON.stringify(form) !== initialSnapshotRef.current;
    if (isDirty && !window.confirm('Tienes cambios sin guardar. ¿Cerrar y descartarlos?')) return;
    onClose?.();
  };

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleAddItineraryDay = () => {
    setForm((prev) => ({
      ...prev,
      itinerary: [
        ...prev.itinerary,
        { day: `Día ${prev.itinerary.length + 1}`, title: '', desc: '' },
      ],
    }));
  };

  const handleUpdateItinerary = (index, field, value) => {
    setForm((prev) => ({
      ...prev,
      itinerary: prev.itinerary.map((step, idx) =>
        idx === index ? { ...step, [field]: value } : step
      ),
    }));
  };

  const handleRemoveItinerary = (index) => {
    setForm((prev) => ({
      ...prev,
      itinerary: prev.itinerary.filter((_, idx) => idx !== index),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors([]);

    const resolvedId = isEdit
      ? initialData.id
      : slugifyId(form.id || form.title) || `item-${Date.now()}`;

    const priceResult = parsePriceInput(form.price);
    const originalPriceResult = parsePriceInput(form.originalPrice);
    const inputErrors = [];
    if (!priceResult.ok) inputErrors.push('Precio no válido. Usa solo números (ej. 8690 o 8.690).');
    if (!originalPriceResult.ok) inputErrors.push('Precio original no válido. Usa solo números.');
    if (inputErrors.length > 0) {
      setErrors(inputErrors);
      return;
    }
    const parsedPrice = priceResult.value;
    const parsedOriginalPrice = originalPriceResult.value;
    const sortRaw = String(form.sortOrder).trim();
    const parsedSortOrder = sortRaw !== '' && Number.isFinite(Number(sortRaw)) ? Number(sortRaw) : 1;

    const basePayload = {
      id: resolvedId,
      title: form.title.trim(),
      status: form.status,
      isActive: Boolean(form.isActive),
      sortOrder: parsedSortOrder,
      media: Array.isArray(form.media) ? form.media : [],
    };

    if (collectionName !== 'banners') {
      basePayload.price = parsedPrice;
      basePayload.currency = form.currency;
      basePayload.priceLabel =
        basePayload.price === null ? form.priceLabel.trim() || 'A consultar' : form.priceLabel.trim();
      basePayload.description = form.description.trim();
      basePayload.features = multilineToArray(form.featuresText);
      basePayload.includes = multilineToArray(form.includesText);
      basePayload.notIncludes = multilineToArray(form.notIncludesText);
      basePayload.importantNotes = multilineToArray(form.importantNotesText);
      basePayload.whatsappMessage = form.whatsappMessage.trim();
    }

    if (collectionName === 'destinations') {
      basePayload.destination = form.destination.trim();
      basePayload.duration = form.duration.trim();
      basePayload.businessLine = form.businessLine;
    }

    if (collectionName === 'offers') {
      basePayload.destination = form.destination.trim();
      basePayload.duration = form.duration.trim();
      basePayload.campaignTag = form.campaignTag.trim();
      if (parsedOriginalPrice !== null) {
        basePayload.originalPrice = parsedOriginalPrice;
      }
      if (form.validFrom) {
        basePayload.validFrom = Timestamp.fromDate(new Date(`${form.validFrom}T00:00:00-05:00`));
      }
      if (form.validUntil) {
        basePayload.validUntil = Timestamp.fromDate(new Date(`${form.validUntil}T23:59:59-05:00`));
      }
      if (form.validFrom && form.validUntil && form.validUntil < form.validFrom) {
        setErrors(['La fecha "Válido hasta" no puede ser anterior a "Válido desde".']);
        return;
      }
    }

    if (collectionName === 'aquawoman_retreats') {
      basePayload.destination = form.destination.trim();
      basePayload.duration = form.duration.trim();
      basePayload.retreatTheme = form.retreatTheme.trim();
      basePayload.spotsLabel = form.spotsLabel.trim();
      basePayload.itinerary = form.itinerary
        .map((step) => ({
          day: String(step.day || '').trim(),
          title: String(step.title || '').trim(),
          desc: String(step.desc || '').trim(),
        }))
        .filter((step) => step.day || step.title || step.desc);
    }

    if (collectionName === 'services') {
      basePayload.summary = form.summary.trim();
      basePayload.icon = form.icon;
      basePayload.ctaLabel = form.ctaLabel.trim() || 'Solicitar asesoría';
    }

    if (collectionName === 'banners') {
      basePayload.ctaLabel = form.ctaLabel.trim() || 'Ver Detalles / Cotizar';
      basePayload.ctaType = form.ctaType;
      basePayload.ctaTarget = form.ctaTarget.trim();
      basePayload.priceHint = form.priceHint.trim();
    }

    const validation = validateDocument(collectionName, basePayload);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    if (!currentUser?.email) {
      setErrors(['La sesión no tiene correo asociado; no se puede auditar el cambio. Vuelve a iniciar sesión.']);
      return;
    }

    setSaving(true);
    try {
      const docRef = doc(db, collectionName, resolvedId);

      // Antes, un título que generaba un ID existente SOBRESCRIBÍA (merge) el documento ajeno en silencio.
      if (!isEdit) {
        const existing = await getDoc(docRef);
        if (existing.exists()) {
          setErrors([
            `Ya existe un registro con el ID "${resolvedId}" en ${collectionName}. Cambia el título o escribe un ID distinto.`,
          ]);
          return;
        }
      }

      const firestorePayload = {
        ...basePayload,
        updatedAt: serverTimestamp(),
        ...(isEdit ? {} : { createdAt: serverTimestamp() }),
      };

      // merge:true no borra campos omitidos: si el admin vació un campo opcional, hay que eliminarlo explícitamente
      // (antes una oferta con "Válido hasta" borrado seguía caducando con la fecha vieja).
      if (isEdit && collectionName === 'offers') {
        if (parsedOriginalPrice === null) firestorePayload.originalPrice = deleteField();
        if (!form.validFrom) firestorePayload.validFrom = deleteField();
        if (!form.validUntil) firestorePayload.validUntil = deleteField();
      }

      // Documento + audit_log en un solo batch (atómico).
      const batch = writeBatch(db);
      batch.set(docRef, firestorePayload, { merge: true });
      batch.set(doc(collection(db, 'audit_logs')), {
        actionType: isEdit ? 'UPDATE' : 'CREATE',
        collection: collectionName,
        documentId: resolvedId,
        adminEmail: currentUser.email,
        timestamp: serverTimestamp(),
        changes: {
          document: {
            from: isEdit ? { title: initialData.title, status: initialData.status } : null,
            to: { title: basePayload.title, status: basePayload.status, isActive: basePayload.isActive },
          },
        },
      });
      await batch.commit();

      onSaved?.();
      onClose?.();
    } catch (err) {
      setErrors([err?.message || 'Error al guardar el documento en Firestore.']);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm"
      onClick={requestClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              {isEdit ? `Editar registro (${initialData.id})` : 'Crear nuevo registro'}
            </h2>
            <p className="text-xs text-slate-400">Colección: {collectionName}</p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Cerrar editor"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Formulario desplazable */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-6">
          {errors.length > 0 && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-rose-950/50 border border-rose-500/35 text-rose-200 text-xs space-y-1"
            >
              <div className="flex items-center gap-2 font-bold text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Revisa los siguientes campos antes de guardar:</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {errors.map((errMsg, idx) => (
                  <li key={idx}>{errMsg}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Bloque 1: Identidad y estado */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-6">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Título *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => updateField('title', e.target.value)}
                placeholder="Ej. Punta Cana Todo Incluido"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                ID {isEdit ? '(fijo)' : '(opcional)'}
              </label>
              <input
                type="text"
                disabled={isEdit}
                value={form.id}
                onChange={(e) => updateField('id', e.target.value)}
                placeholder="auto-generado"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-300 disabled:opacity-50 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Orden</label>
              <input
                type="number"
                value={form.sortOrder}
                onChange={(e) => updateField('sortOrder', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Estado</label>
              <select
                value={form.status}
                onChange={(e) => updateField('status', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="draft">Borrador (oculto)</option>
                <option value="published">Publicado (visible)</option>
              </select>
            </div>

            <div className="md:col-span-8 flex items-end pb-2">
              <label className="inline-flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => updateField('isActive', e.target.checked)}
                  className="w-4 h-4 rounded accent-[#25D366]"
                />
                <span>Registro activo (desmarcar para pausar sin eliminar)</span>
              </label>
            </div>
          </div>

          {/* Campos específicos por colección */}
          {(collectionName === 'destinations' ||
            collectionName === 'offers' ||
            collectionName === 'aquawoman_retreats') && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-800">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Destino / Ubicación
                </label>
                <input
                  type="text"
                  value={form.destination}
                  onChange={(e) => updateField('destination', e.target.value)}
                  placeholder="Ej. Cancún, México"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Duración</label>
                <input
                  type="text"
                  value={form.duration}
                  onChange={(e) => updateField('duration', e.target.value)}
                  placeholder="Ej. 5 Días / 4 Noches"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              {collectionName === 'destinations' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Línea de negocio
                  </label>
                  <select
                    value={form.businessLine}
                    onChange={(e) => updateField('businessLine', e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    {BUSINESS_LINES.map((line) => (
                      <option key={line} value={line}>
                        {BUSINESS_LINE_LABELS[line] || line}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {collectionName === 'offers' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Etiqueta de campaña
                  </label>
                  <input
                    type="text"
                    value={form.campaignTag}
                    onChange={(e) => updateField('campaignTag', e.target.value)}
                    placeholder="Ej. Black Days"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              )}

              {collectionName === 'aquawoman_retreats' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Etiqueta de cupos
                  </label>
                  <input
                    type="text"
                    value={form.spotsLabel}
                    onChange={(e) => updateField('spotsLabel', e.target.value)}
                    placeholder="Ej. Cupos limitados a 15"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              )}
            </div>
          )}

          {/* Vigencia para Ofertas */}
          {collectionName === 'offers' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Válido desde (opcional)
                </label>
                <input
                  type="date"
                  value={form.validFrom}
                  onChange={(e) => updateField('validFrom', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Válido hasta (se oculta automáticamente al vencer)
                </label>
                <input
                  type="date"
                  value={form.validUntil}
                  onChange={(e) => updateField('validUntil', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          {/* Campos específicos de Servicios */}
          {collectionName === 'services' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-800">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Icono</label>
                <select
                  value={form.icon}
                  onChange={(e) => updateField('icon', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="visa">Visas (visa)</option>
                  <option value="medical">Asistencia Médica (medical)</option>
                  <option value="sim">SIM Internacional (sim)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Texto del botón CTA
                </label>
                <input
                  type="text"
                  value={form.ctaLabel}
                  onChange={(e) => updateField('ctaLabel', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Resumen corto
                </label>
                <input
                  type="text"
                  value={form.summary}
                  onChange={(e) => updateField('summary', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          {/* Campos específicos de Banners */}
          {collectionName === 'banners' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Texto del botón CTA
                </label>
                <input
                  type="text"
                  value={form.ctaLabel}
                  onChange={(e) => updateField('ctaLabel', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Tipo de acción CTA
                </label>
                <select
                  value={form.ctaType}
                  onChange={(e) => updateField('ctaType', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="product">Abrir producto (destinations/id)</option>
                  <option value="route">Navegar a ruta interna (/ofertas)</option>
                  <option value="whatsapp">Abrir WhatsApp con mensaje</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Destino CTA (target)
                </label>
                <input
                  type="text"
                  value={form.ctaTarget}
                  onChange={(e) => updateField('ctaTarget', e.target.value)}
                  placeholder="Ej. destinations/mar-01 o /ofertas"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Texto de precio sugerido (opcional)
                </label>
                <input
                  type="text"
                  value={form.priceHint}
                  onChange={(e) => updateField('priceHint', e.target.value)}
                  placeholder="Ej. Desde $1.753.000 COP"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          {/* Precios (todas excepto banners) */}
          {collectionName !== 'banners' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 pt-2 border-t border-slate-800">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Precio numérico (vacío = A consultar)
                </label>
                <input
                  type="number"
                  value={form.price}
                  onChange={(e) => updateField('price', e.target.value)}
                  placeholder="Ej. 2820000"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              {collectionName === 'offers' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Precio anterior (tachado)
                  </label>
                  <input
                    type="number"
                    value={form.originalPrice}
                    onChange={(e) => updateField('originalPrice', e.target.value)}
                    placeholder="Ej. 3200000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Moneda</label>
                <select
                  value={form.currency}
                  onChange={(e) => updateField('currency', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="COP">COP</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Etiqueta de precio
                </label>
                <input
                  type="text"
                  value={form.priceLabel}
                  onChange={(e) => updateField('priceLabel', e.target.value)}
                  placeholder="A consultar"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          {/* Galería Multimedia */}
          <div className="pt-2 border-t border-slate-800">
            <MediaManager
              media={form.media}
              onChange={(nextMedia) => updateField('media', nextMedia)}
              onUploadingChange={setUploadingMedia}
              folder="media"
            />
            {collectionName === 'banners' && (
              <p className="text-[11px] text-amber-400 mt-2">
                Nota: Los banners publicados requieren exactamente 1 imagen o video en la galería.
              </p>
            )}
          </div>

          {/* Textos y listas (todas excepto banners) */}
          {collectionName !== 'banners' && (
            <div className="space-y-4 pt-2 border-t border-slate-800">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Descripción principal
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Incluye (una línea por ítem)
                  </label>
                  <textarea
                    rows={4}
                    value={form.includesText}
                    onChange={(e) => updateField('includesText', e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    No incluye (una línea por ítem)
                  </label>
                  <textarea
                    rows={4}
                    value={form.notIncludesText}
                    onChange={(e) => updateField('notIncludesText', e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Etiquetas / Features (una línea por ítem)
                  </label>
                  <textarea
                    rows={3}
                    value={form.featuresText}
                    onChange={(e) => updateField('featuresText', e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Notas importantes (una línea por ítem)
                  </label>
                  <textarea
                    rows={3}
                    value={form.importantNotesText}
                    onChange={(e) => updateField('importantNotesText', e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Mensaje personalizado para WhatsApp (sin escribir &ldquo;Hola Viajes Aqua Travel&rdquo;)
                </label>
                <input
                  type="text"
                  value={form.whatsappMessage}
                  onChange={(e) => updateField('whatsappMessage', e.target.value)}
                  placeholder="Quiero recibir cotización para..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          {/* Itinerario estructurado para AquaWoman */}
          {collectionName === 'aquawoman_retreats' && (
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Itinerario por días</h3>
                <button
                  type="button"
                  onClick={handleAddItineraryDay}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600/20 border border-purple-500/40 text-purple-300 hover:bg-purple-600/30 text-xs font-semibold transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Agregar día</span>
                </button>
              </div>

              {form.itinerary.map((step, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2 p-3 rounded-xl bg-slate-950 border border-slate-800"
                >
                  <input
                    type="text"
                    value={step.day || ''}
                    onChange={(e) => handleUpdateItinerary(idx, 'day', e.target.value)}
                    placeholder="Día 1"
                    className="md:col-span-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={step.title || ''}
                    onChange={(e) => handleUpdateItinerary(idx, 'title', e.target.value)}
                    placeholder="Título del día"
                    className="md:col-span-3 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={step.desc || ''}
                    onChange={(e) => handleUpdateItinerary(idx, 'desc', e.target.value)}
                    placeholder="Descripción de actividades"
                    className="md:col-span-6 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveItinerary(idx)}
                    aria-label="Eliminar día"
                    className="md:col-span-1 flex items-center justify-center p-2 rounded-lg bg-rose-950/40 text-rose-400 hover:bg-rose-900/50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Footer de guardado */}
          <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={requestClose}
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || uploadingMedia}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1DA851] disabled:opacity-50 text-[#04210f] text-sm font-bold transition cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{saving ? 'Guardando...' : 'Guardar registro'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}