import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  AlertCircle,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { db } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import ResourceEditor from '../../components/admin/ResourceEditor';
import { commitWithAudit } from '../../utils/auditLogger';
import { formatPrice } from '../../utils/price';

const COLLECTION_META = {
  destinations: {
    title: 'Destinos del Catálogo',
    subtitle: 'Administra paquetes de Caribe, Colombia, Suramérica y Bucket List.',
  },
  offers: {
    title: 'Ofertas y Campañas',
    subtitle: 'Gestiona promociones de temporada con vigencia automática.',
  },
  aquawoman_retreats: {
    title: 'Retiros Aqua Woman',
    subtitle: 'Administra experiencias femeninas, galerías e itinerarios día a día.',
  },
  services: {
    title: 'Servicios Adicionales',
    subtitle: 'Visas, asistencia médica y conectividad internacional.',
  },
  banners: {
    title: 'Banners del Hero (Inicio)',
    subtitle: 'Slides destacados del carrusel principal.',
  },
};

export default function ResourceManager({ collectionName = 'destinations' }) {
  const { currentUser } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [editorState, setEditorState] = useState({ open: false, item: null });
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState('');

  // El estado se reinicia por remount: App.jsx asigna `key={collectionName}` a cada ruta.
  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, collectionName),
      (snapshot) => {
        const docs = snapshot.docs
          .map((docSnap) => ({
            id: docSnap.id,
            ...docSnap.data(),
          }))
          .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
        setItems(docs);
        setLoading(false);
      },
      (err) => {
        setActionError(err?.message || 'No se pudo leer la colección desde Firestore.');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [collectionName]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === 'published' && item.status !== 'published') return false;
      if (statusFilter === 'draft' && item.status !== 'draft') return false;
      if (statusFilter === 'inactive' && item.isActive !== false) return false;

      if (!q) return true;
      const haystack = `${item.id} ${item.title || ''} ${item.destination || ''} ${item.businessLine || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [items, search, statusFilter]);

  const handleToggleStatus = async (item) => {
    setActionError('');
    const nextStatus = item.status === 'published' ? 'draft' : 'published';

    if (nextStatus === 'published' && collectionName !== 'services') {
      const mediaCount = Array.isArray(item.media) ? item.media.length : 0;
      if (mediaCount === 0) {
        setActionError(
          `No puedes publicar "${item.title}" sin al menos 1 imagen o video en su galería. Edítalo primero.`
        );
        return;
      }
      if (collectionName === 'banners' && mediaCount !== 1) {
        setActionError(
          `El banner "${item.title}" debe tener exactamente 1 elemento multimedia para publicarse.`
        );
        return;
      }
    }

    if (!currentUser?.email) {
      setActionError('La sesión no tiene correo asociado; no se puede auditar el cambio.');
      return;
    }

    setBusyId(item.id);
    try {
      // Cambio + audit_log en un solo batch: o se guardan ambos o ninguno.
      await commitWithAudit({
        actionType: 'TOGGLE_STATUS',
        collectionName,
        documentId: item.id,
        adminEmail: currentUser.email,
        nextData: { status: nextStatus },
        changes: { status: { from: item.status, to: nextStatus } },
        operation: 'update',
      });
    } catch (err) {
      setActionError(err?.message || 'Error al cambiar el estado de publicación.');
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (item) => {
    const confirmed = window.confirm(
      `¿Seguro que deseas eliminar "${item.title || item.id}" de forma permanente?`
    );
    if (!confirmed) return;

    if (!currentUser?.email) {
      setActionError('La sesión no tiene correo asociado; no se puede auditar la eliminación.');
      return;
    }

    setActionError('');
    setBusyId(item.id);
    try {
      await commitWithAudit({
        actionType: 'DELETE',
        collectionName,
        documentId: item.id,
        adminEmail: currentUser.email,
        changes: { deletedTitle: { from: item.title || item.id, to: null } },
        operation: 'delete',
      });
    } catch (err) {
      setActionError(err?.message || 'Error al eliminar el registro.');
    } finally {
      setBusyId('');
    }
  };

  const meta = COLLECTION_META[collectionName] || {
    title: collectionName,
    subtitle: 'Gestión de registros.',
  };

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">{meta.title}</h1>
          <p className="text-sm text-slate-400 mt-1">{meta.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setEditorState({ open: true, item: null })}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1DA851] text-[#04210f] font-bold text-sm transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Crear nuevo</span>
        </button>
      </div>

      {/* Filtros y búsqueda */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título, destino o ID..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'all', label: `Todos (${items.length})` },
            { id: 'published', label: 'Publicados' },
            { id: 'draft', label: 'Borradores' },
            { id: 'inactive', label: 'Pausados' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-950/50 border border-rose-500/35 text-rose-200 text-xs flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Tabla de registros */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-slate-400 text-sm">
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            <span>Cargando registros...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No se encontraron registros con los filtros actuales.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 bg-slate-950/60">
                  <th className="py-3.5 px-4">Elemento</th>
                  <th className="py-3.5 px-4">Tarifa / Info</th>
                  <th className="py-3.5 px-4">Estado</th>
                  <th className="py-3.5 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {filteredItems.map((item) => {
                  const thumb = item.media?.[0]?.url || item.image || '';
                  const isBusy = busyId === item.id;
                  const priceDisplay =
                    collectionName === 'banners'
                      ? item.ctaTarget || '—'
                      : formatPrice(item.price, item.currency, item.priceLabel);

                  return (
                    <tr key={item.id} className="hover:bg-slate-800/35 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-14 h-10 rounded-lg overflow-hidden bg-slate-950 border border-slate-800 shrink-0">
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={item.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full bg-slate-800/60" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate max-w-xs">
                              {item.title || 'Sin título'}
                            </p>
                            <p className="text-xs text-slate-400 truncate max-w-xs">
                              {item.id}
                              {item.destination ? ` · ${item.destination}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-slate-200 font-medium whitespace-nowrap">
                        {priceDisplay}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                              item.status === 'published'
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            }`}
                          >
                            {item.status === 'published' ? 'Publicado' : 'Borrador'}
                          </span>
                          {item.isActive === false && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] bg-slate-800 text-slate-400">
                              Pausado
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleStatus(item)}
                            title={
                              item.status === 'published'
                                ? 'Pasar a borrador'
                                : 'Publicar en la web'
                            }
                            className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600 disabled:opacity-40 transition cursor-pointer"
                          >
                            {item.status === 'published' ? (
                              <EyeOff className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <Eye className="w-4 h-4 text-[#25D366]" aria-hidden="true" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setEditorState({ open: true, item })}
                            title="Editar"
                            className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-blue-400 hover:text-blue-300 hover:border-blue-500/50 disabled:opacity-40 transition cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(item)}
                            title="Eliminar"
                            className="p-2 rounded-lg bg-rose-950/40 border border-rose-500/30 text-rose-400 hover:bg-rose-900/50 disabled:opacity-40 transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editorState.open && (
        <ResourceEditor
          collectionName={collectionName}
          initialData={editorState.item}
          onClose={() => setEditorState({ open: false, item: null })}
        />
      )}
    </div>
  );
}