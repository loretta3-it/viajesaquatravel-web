import { useEffect, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Building2,
  CheckCircle2,
  Loader2,
  Save,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { db } from '../../config/firebase';
import { siteConfig } from '../../config/siteConfig';
import { useAuth } from '../../context/AuthContext';
import { logAuditAction } from '../../utils/auditLogger';

const INITIAL_AGENCY = {
  phone: siteConfig.agency?.phone || '',
  whatsappNumber: siteConfig.agency?.whatsappNumber || '',
  email: siteConfig.agency?.email || '',
  addressLine1: siteConfig.agency?.addressLine1 || '',
  addressLine2: siteConfig.agency?.addressLine2 || '',
  hours: {
    weekdays: siteConfig.agency?.hours?.weekdays || '9am a 6pm',
    saturday: siteConfig.agency?.hours?.saturday || '9am a 1pm',
    sundayAndHolidays: siteConfig.agency?.hours?.sundayAndHolidays || 'Cerrado',
  },
  social: {
    facebook: siteConfig.agency?.social?.facebook || '',
    instagram: siteConfig.agency?.social?.instagram || '',
    tiktok: siteConfig.agency?.social?.tiktok || '',
  },
};

const INITIAL_REVIEWS = {
  provider: 'google',
  widgetId: '',
  profileUrl: '',
  isVisible: false,
};

export default function AgencySettings() {
  const { currentUser } = useAuth();
  const [agencyForm, setAgencyForm] = useState(INITIAL_AGENCY);
  const [reviewsForm, setReviewsForm] = useState(INITIAL_REVIEWS);
  const [prevAgency, setPrevAgency] = useState(null);
  const [prevReviews, setPrevReviews] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingAgency, setSavingAgency] = useState(false);
  const [savingReviews, setSavingReviews] = useState(false);
  const [agencyMsg, setAgencyMsg] = useState({ type: '', text: '' });
  const [reviewsMsg, setReviewsMsg] = useState({ type: '', text: '' });

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [agencySnap, reviewsSnap] = await Promise.all([
          getDoc(doc(db, 'settings', 'agency')),
          getDoc(doc(db, 'settings', 'reviews')),
        ]);

        if (agencySnap.exists()) {
          const data = agencySnap.data();
          const merged = {
            ...INITIAL_AGENCY,
            ...data,
            hours: { ...INITIAL_AGENCY.hours, ...(data.hours || {}) },
            social: { ...INITIAL_AGENCY.social, ...(data.social || {}) },
          };
          setAgencyForm(merged);
          setPrevAgency(merged);
        }

        if (reviewsSnap.exists()) {
          const mergedReviews = { ...INITIAL_REVIEWS, ...reviewsSnap.data() };
          setReviewsForm(mergedReviews);
          setPrevReviews(mergedReviews);
        }
      } catch {
        setAgencyMsg({
          type: 'error',
          text: 'No se pudieron cargar las configuraciones desde Firestore.',
        });
      } finally {
        setLoading(false);
      }
    };

    fetchAll();
  }, []);

  const handleSaveAgency = async (e) => {
    e.preventDefault();
    setSavingAgency(true);
    setAgencyMsg({ type: '', text: '' });

    try {
      const payload = {
        phone: agencyForm.phone.trim(),
        whatsappNumber: agencyForm.whatsappNumber.replace(/[^\d]/g, ''),
        email: agencyForm.email.trim(),
        addressLine1: agencyForm.addressLine1.trim(),
        addressLine2: agencyForm.addressLine2.trim(),
        hours: {
          weekdays: agencyForm.hours.weekdays.trim(),
          saturday: agencyForm.hours.saturday.trim(),
          sundayAndHolidays: agencyForm.hours.sundayAndHolidays.trim(),
        },
        social: {
          facebook: agencyForm.social.facebook.trim(),
          instagram: agencyForm.social.instagram.trim(),
          tiktok: agencyForm.social.tiktok.trim(),
        },
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'settings', 'agency'), payload, { merge: true });

      if (currentUser?.email) {
        await logAuditAction({
          actionType: 'UPDATE',
          collectionName: 'settings',
          documentId: 'agency',
          adminEmail: currentUser.email,
          changes: {
            agency: { from: prevAgency, to: payload },
          },
        });
      }

      setPrevAgency(agencyForm);
      setAgencyMsg({
        type: 'success',
        text: 'Datos de la agencia guardados y publicados en tiempo real.',
      });
    } catch (err) {
      setAgencyMsg({
        type: 'error',
        text: err?.message || 'Error al guardar los datos de la agencia.',
      });
    } finally {
      setSavingAgency(false);
    }
  };

  const handleSaveReviews = async (e) => {
    e.preventDefault();
    setSavingReviews(true);
    setReviewsMsg({ type: '', text: '' });

    try {
      const cleanWidgetId = reviewsForm.widgetId.replace(/[<>]/g, '').trim();
      const cleanProfileUrl = reviewsForm.profileUrl.trim();

      if (cleanProfileUrl && !/^https?:\/\//i.test(cleanProfileUrl)) {
        throw new Error('La URL del perfil de Google debe iniciar con https://.');
      }

      const payload = {
        id: 'reviews',
        provider: ['google', 'elfsight', 'trustindex'].includes(reviewsForm.provider)
          ? reviewsForm.provider
          : 'google',
        widgetId: cleanWidgetId,
        profileUrl: cleanProfileUrl,
        isVisible: Boolean(reviewsForm.isVisible),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'settings', 'reviews'), payload, { merge: true });

      if (currentUser?.email) {
        await logAuditAction({
          actionType: 'UPDATE',
          collectionName: 'settings',
          documentId: 'reviews',
          adminEmail: currentUser.email,
          changes: {
            reviews: { from: prevReviews, to: payload },
          },
        });
      }

      setPrevReviews(reviewsForm);
      setReviewsMsg({
        type: 'success',
        text: 'Configuración de reseñas actualizada correctamente.',
      });
    } catch (err) {
      setReviewsMsg({
        type: 'error',
        text: err?.message || 'Error al guardar la configuración de reseñas.',
      });
    } finally {
      setSavingReviews(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center text-slate-400 gap-2">
        <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
        <span>Cargando configuración de agencia y reseñas...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white">Configuración de Agencia y Reseñas</h1>
        <p className="text-sm text-slate-400 mt-1">
          Actualiza los datos de contacto, horarios, redes sociales y el enlace verificado de
          reseñas en Google.
        </p>
      </div>

      {/* Formulario 1: settings/agency */}
      <form
        onSubmit={handleSaveAgency}
        className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-6"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-slate-800 pb-3">
          <Building2 className="w-4 h-4 text-blue-400" aria-hidden="true" />
          <span>Datos de Contacto y Oficina</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="ag-phone" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Teléfono fijo / móvil
            </label>
            <input
              id="ag-phone"
              type="text"
              value={agencyForm.phone}
              onChange={(e) => setAgencyForm((prev) => ({ ...prev, phone: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label htmlFor="ag-wa" className="block text-xs font-semibold text-slate-300 mb-1.5">
              WhatsApp (solo dígitos con indicativo)
            </label>
            <input
              id="ag-wa"
              type="text"
              value={agencyForm.whatsappNumber}
              onChange={(e) =>
                setAgencyForm((prev) => ({ ...prev, whatsappNumber: e.target.value }))
              }
              placeholder="573043321590"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label htmlFor="ag-email" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Correo electrónico
            </label>
            <input
              id="ag-email"
              type="email"
              value={agencyForm.email}
              onChange={(e) => setAgencyForm((prev) => ({ ...prev, email: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ag-addr1" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Dirección línea 1
            </label>
            <input
              id="ag-addr1"
              type="text"
              value={agencyForm.addressLine1}
              onChange={(e) =>
                setAgencyForm((prev) => ({ ...prev, addressLine1: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label htmlFor="ag-addr2" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Dirección línea 2
            </label>
            <input
              id="ag-addr2"
              type="text"
              value={agencyForm.addressLine2}
              onChange={(e) =>
                setAgencyForm((prev) => ({ ...prev, addressLine2: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Horario Lunes a Viernes
            </label>
            <input
              type="text"
              value={agencyForm.hours.weekdays}
              onChange={(e) =>
                setAgencyForm((prev) => ({
                  ...prev,
                  hours: { ...prev.hours, weekdays: e.target.value },
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Horario Sábados
            </label>
            <input
              type="text"
              value={agencyForm.hours.saturday}
              onChange={(e) =>
                setAgencyForm((prev) => ({
                  ...prev,
                  hours: { ...prev.hours, saturday: e.target.value },
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Domingos y Festivos
            </label>
            <input
              type="text"
              value={agencyForm.hours.sundayAndHolidays}
              onChange={(e) =>
                setAgencyForm((prev) => ({
                  ...prev,
                  hours: { ...prev.hours, sundayAndHolidays: e.target.value },
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-800">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Facebook URL</label>
            <input
              type="url"
              value={agencyForm.social.facebook}
              onChange={(e) =>
                setAgencyForm((prev) => ({
                  ...prev,
                  social: { ...prev.social, facebook: e.target.value },
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Instagram URL</label>
            <input
              type="url"
              value={agencyForm.social.instagram}
              onChange={(e) =>
                setAgencyForm((prev) => ({
                  ...prev,
                  social: { ...prev.social, instagram: e.target.value },
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">TikTok URL</label>
            <input
              type="url"
              value={agencyForm.social.tiktok}
              onChange={(e) =>
                setAgencyForm((prev) => ({
                  ...prev,
                  social: { ...prev.social, tiktok: e.target.value },
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        {agencyMsg.text && (
          <div
            role="status"
            className={`p-3.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
              agencyMsg.type === 'success'
                ? 'bg-emerald-950/50 border border-emerald-500/30 text-emerald-300'
                : 'bg-rose-950/50 border border-rose-500/30 text-rose-300'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{agencyMsg.text}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingAgency}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#25D366] hover:bg-[#1DA851] disabled:opacity-50 text-[#04210f] font-bold text-sm transition cursor-pointer"
          >
            {savingAgency ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{savingAgency ? 'Guardando...' : 'Guardar datos de agencia'}</span>
          </button>
        </div>
      </form>

      {/* Formulario 2: settings/reviews */}
      <form
        onSubmit={handleSaveReviews}
        className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-6"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Star className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Reseñas y Perfil de Negocio en Google</span>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#25D366]" aria-hidden="true" />
            Sin HTML crudo (XSS protegido)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="rev-url" className="block text-xs font-semibold text-slate-300 mb-1.5">
              URL del Perfil de Negocio en Google
            </label>
            <input
              id="rev-url"
              type="url"
              value={reviewsForm.profileUrl}
              onChange={(e) =>
                setReviewsForm((prev) => ({ ...prev, profileUrl: e.target.value }))
              }
              placeholder="https://g.page/r/..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label htmlFor="rev-provider" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Proveedor de widget (opcional)
            </label>
            <select
              id="rev-provider"
              value={reviewsForm.provider}
              onChange={(e) =>
                setReviewsForm((prev) => ({ ...prev, provider: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="google">Google Business Profile</option>
              <option value="elfsight">Elfsight</option>
              <option value="trustindex">Trustindex</option>
            </select>
          </div>

          <div>
            <label htmlFor="rev-widget" className="block text-xs font-semibold text-slate-300 mb-1.5">
              ID del Widget (solo identificador, no código HTML)
            </label>
            <input
              id="rev-widget"
              type="text"
              value={reviewsForm.widgetId}
              onChange={(e) =>
                setReviewsForm((prev) => ({ ...prev, widgetId: e.target.value }))
              }
              placeholder="Ej. abc123-widget-id"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={reviewsForm.isVisible}
            onChange={(e) =>
              setReviewsForm((prev) => ({ ...prev, isVisible: e.target.checked }))
            }
            className="w-4 h-4 rounded accent-[#25D366]"
          />
          <span>Mostrar widget verificado en la sección de reseñas</span>
        </label>

        {reviewsMsg.text && (
          <div
            role="status"
            className={`p-3.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
              reviewsMsg.type === 'success'
                ? 'bg-emerald-950/50 border border-emerald-500/30 text-emerald-300'
                : 'bg-rose-950/50 border border-rose-500/30 text-rose-300'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{reviewsMsg.text}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingReviews}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold text-sm transition cursor-pointer"
          >
            {savingReviews ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{savingReviews ? 'Guardando...' : 'Guardar reseñas'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}