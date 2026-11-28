import { useEffect, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CheckCircle2, Eye, Loader2, Palette, Save, Sparkles } from 'lucide-react';
import { db } from '../../config/firebase';
import { siteConfig } from '../../config/siteConfig';
import { useAuth } from '../../context/AuthContext';
import { logAuditAction } from '../../utils/auditLogger';

const PALETTE_PRESETS = [
  {
    id: 'amber',
    name: 'Ámbar Oficial',
    bgFrom: '#F59E0B',
    bgTo: '#EAB308',
    text: '#0F172A',
    glow: '#F59E0B',
  },
  {
    id: 'emerald',
    name: 'Esmeralda',
    bgFrom: '#10B981',
    bgTo: '#25D366',
    text: '#04210F',
    glow: '#25D366',
  },
  {
    id: 'blue',
    name: 'Azul Aqua',
    bgFrom: '#2563EB',
    bgTo: '#06B6D4',
    text: '#FFFFFF',
    glow: '#38BDF8',
  },
  {
    id: 'crimson',
    name: 'Rojo Black Days',
    bgFrom: '#DC2626',
    bgTo: '#F43F5E',
    text: '#FFFFFF',
    glow: '#F43F5E',
  },
  {
    id: 'purple',
    name: 'Morado AquaWoman',
    bgFrom: '#EC4899',
    bgTo: '#9333EA',
    text: '#FFFFFF',
    glow: '#C084FC',
  },
];

const INITIAL_STATE = {
  label: siteConfig.seed?.settings?.promo_button?.label || 'Black Friday Ofertas',
  isVisible: true,
  targetPath: '/ofertas',
  pulse: true,
  palette: {
    preset: 'amber',
    bgFrom: '#F59E0B',
    bgTo: '#EAB308',
    text: '#0F172A',
    glow: '#F59E0B',
  },
};

export default function PromoButtonSettings() {
  const { currentUser } = useAuth();
  const [form, setForm] = useState(INITIAL_STATE);
  const [previousData, setPreviousData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    const fetchPromo = async () => {
      try {
        const snap = await getDoc(doc(db, 'settings', 'promo_button'));
        if (snap.exists()) {
          const data = snap.data();
          const merged = {
            ...INITIAL_STATE,
            ...data,
            palette: {
              ...INITIAL_STATE.palette,
              ...(data.palette || {}),
            },
          };
          setForm(merged);
          setPreviousData(merged);
        }
      } catch {
        setStatusMessage({
          type: 'error',
          text: 'No se pudo cargar la configuración actual desde Firestore.',
        });
      } finally {
        setLoading(false);
      }
    };

    fetchPromo();
  }, []);

  const applyPreset = (preset) => {
    setForm((prev) => ({
      ...prev,
      palette: {
        preset: preset.id,
        bgFrom: preset.bgFrom,
        bgTo: preset.bgTo,
        text: preset.text,
        glow: preset.glow,
      },
    }));
  };

  const handlePaletteField = (field, value) => {
    setForm((prev) => ({
      ...prev,
      palette: {
        ...prev.palette,
        preset: 'custom',
        [field]: value,
      },
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage({ type: '', text: '' });

    try {
      const payload = {
        id: 'promo_button',
        label: form.label.trim() || 'Ofertas Especiales',
        isVisible: Boolean(form.isVisible),
        targetPath: form.targetPath.trim() || '/ofertas',
        pulse: Boolean(form.pulse),
        palette: {
          preset: form.palette.preset || 'custom',
          bgFrom: form.palette.bgFrom || '#F59E0B',
          bgTo: form.palette.bgTo || '#EAB308',
          text: form.palette.text || '#0F172A',
          glow: form.palette.glow || '#F59E0B',
        },
        updatedBy: currentUser?.email || 'admin',
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'settings', 'promo_button'), payload, { merge: true });

      if (currentUser?.email) {
        await logAuditAction({
          actionType: 'UPDATE',
          collectionName: 'settings',
          documentId: 'promo_button',
          adminEmail: currentUser.email,
          changes: {
            promo_button: {
              from: previousData,
              to: {
                label: payload.label,
                isVisible: payload.isVisible,
                targetPath: payload.targetPath,
                pulse: payload.pulse,
                palette: payload.palette,
              },
            },
          },
        });
      }

      setPreviousData(form);
      setStatusMessage({
        type: 'success',
        text: 'Botón promocional actualizado en vivo correctamente.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Error al guardar la configuración del botón.',
      });
    } finally {
      setSaving(false);
    }
  };

  const previewStyle = {
    '--promo-bg-from': form.palette.bgFrom,
    '--promo-bg-to': form.palette.bgTo,
    '--promo-text': form.palette.text,
    '--promo-glow': form.palette.glow,
    backgroundImage: 'linear-gradient(135deg, var(--promo-bg-from), var(--promo-bg-to))',
    color: 'var(--promo-text)',
    boxShadow: `0 6px 20px -6px ${form.palette.glow}`,
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center text-slate-400 gap-2">
        <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
        <span>Cargando configuración del botón promocional...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Botón Promocional del Navbar</h1>
        <p className="text-sm text-slate-400 mt-1">
          Personaliza el texto, visibilidad, destino y colores del botón destacado de campañas en
          tiempo real.
        </p>
      </div>

      {/* Vista previa en vivo */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4">
          <Eye className="w-4 h-4 text-blue-400" aria-hidden="true" />
          <span>Vista previa en vivo (Navbar)</span>
        </div>

        <div className="rounded-xl bg-[#0B1220] border border-slate-800 px-6 py-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/logo-circle.png"
              alt="Logo"
              className="h-8 w-8 object-contain"
            />
            <span className="text-sm font-bold text-white hidden sm:inline">
              Viajes Aqua Travel
            </span>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-xs text-slate-400 hidden md:inline">Inicio · Nosotros · Servicios</span>
            {form.isVisible ? (
              <span
                style={previewStyle}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold tracking-tight ${
                  form.pulse ? 'promo-pulse' : ''
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{form.label || 'Ofertas Especiales'}</span>
              </span>
            ) : (
              <span className="text-xs italic text-slate-500 border border-dashed border-slate-700 px-3 py-1.5 rounded-full">
                Botón oculto en el sitio público
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Formulario */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-6"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="promo-label" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Texto del botón
            </label>
            <input
              id="promo-label"
              type="text"
              required
              value={form.label}
              onChange={(e) => setForm((prev) => ({ ...prev, label: e.target.value }))}
              placeholder="Ej. Black Friday Ofertas"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label htmlFor="promo-path" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Ruta de destino
            </label>
            <input
              id="promo-path"
              type="text"
              required
              value={form.targetPath}
              onChange={(e) => setForm((prev) => ({ ...prev, targetPath: e.target.value }))}
              placeholder="/ofertas"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6">
          <label className="inline-flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isVisible}
              onChange={(e) => setForm((prev) => ({ ...prev, isVisible: e.target.checked }))}
              className="w-4 h-4 rounded accent-[#25D366]"
            />
            <span>Mostrar botón en el Navbar público</span>
          </label>

          <label className="inline-flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={form.pulse}
              onChange={(e) => setForm((prev) => ({ ...prev, pulse: e.target.checked }))}
              className="w-4 h-4 rounded accent-[#25D366]"
            />
            <span>Activar animación de pulso sutil</span>
          </label>
        </div>

        {/* Presets de paleta */}
        <div className="space-y-3 pt-2 border-t border-slate-800">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Palette className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Paletas predefinidas</span>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {PALETTE_PRESETS.map((preset) => {
              const isSelected = form.palette.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    isSelected
                      ? 'bg-slate-800 border-white text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0"
                    style={{
                      backgroundImage: `linear-gradient(135deg, ${preset.bgFrom}, ${preset.bgTo})`,
                    }}
                  />
                  <span>{preset.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Colores personalizados */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { key: 'bgFrom', label: 'Degradado inicio' },
            { key: 'bgTo', label: 'Degradado fin' },
            { key: 'text', label: 'Color de texto' },
            { key: 'glow', label: 'Color de brillo' },
          ].map((field) => (
            <div key={field.key} className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-400">{field.label}</label>
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800">
                <input
                  type="color"
                  value={form.palette[field.key]}
                  onChange={(e) => handlePaletteField(field.key, e.target.value)}
                  className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                />
                <input
                  type="text"
                  value={form.palette[field.key]}
                  onChange={(e) => handlePaletteField(field.key, e.target.value)}
                  className="w-full bg-transparent text-xs font-mono text-slate-200 focus:outline-none"
                />
              </div>
            </div>
          ))}
        </div>

        {statusMessage.text && (
          <div
            role="status"
            className={`p-3.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-950/50 border border-emerald-500/30 text-emerald-300'
                : 'bg-rose-950/50 border border-rose-500/30 text-rose-300'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{statusMessage.text}</span>
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#25D366] hover:bg-[#1DA851] disabled:opacity-50 text-[#04210f] font-bold text-sm transition cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{saving ? 'Guardando...' : 'Guardar cambios'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}