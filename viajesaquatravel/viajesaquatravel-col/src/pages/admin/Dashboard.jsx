import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  Filter,
  Info,
  LayoutDashboard,
  Loader2,
  MessageSquare,
  PauseCircle,
  PieChart,
  RefreshCw,
  Sparkles,
  Tag,
  TrendingUp,
  Users,
} from 'lucide-react';
import { db } from '../../config/firebase';

const COLLECTIONS = [
  'destinations',
  'offers',
  'aquawoman_retreats',
  'services',
  'banners',
];

const ROUTE_BY_COLLECTION = {
  destinations: '/admin/destinations',
  offers: '/admin/offers',
  aquawoman_retreats: '/admin/aquawoman',
  services: '/admin/services',
  banners: '/admin/banners',
};

const DEMO_FUNNEL = [
  { stage: 'Chats recibidos por WhatsApp', count: 118, conversion: '100% base', widthPct: 100 },
  { stage: 'Cotizaciones enviadas', count: 84, conversion: '71% de chats', widthPct: 71 },
  { stage: 'Abonos / Reservas activas', count: 29, conversion: '35% de cotiz.', widthPct: 35 },
  { stage: 'Viajes confirmados (Cierres)', count: 24, conversion: '83% de abonos', widthPct: 24 },
];

const DEMO_REVENUE_BY_LINE = [
  { label: 'Destinos Bucket List', amountLabel: '$78M COP', value: 78 },
  { label: 'Caribe Todo Incluido', amountLabel: '$42M COP', value: 42 },
  { label: 'Aqua Woman Experience', amountLabel: '$24M COP', value: 24 },
  { label: 'Suramérica', amountLabel: '$14M COP', value: 14 },
  { label: 'Escapadas por Colombia', amountLabel: '$6M COP', value: 6 },
];

const DEMO_AGENDA = [
  {
    id: 'rem-1',
    client: 'Cliente A — Retiro Aqua Woman Ráquira',
    task: 'Saldo final vence en 3 días.',
    badge: 'Cobro pendiente',
    badgeStyle: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  },
  {
    id: 'rem-2',
    client: 'Cliente B — Punta Cana Todo Incluido',
    task: 'Regresó ayer → Enviar enlace de reseña Google.',
    badge: 'Post-venta / SEO',
    badgeStyle: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  },
  {
    id: 'rem-3',
    client: 'Cliente C — Japón Temporada de Cerezos',
    task: 'Verificar pasaporte y trámite de visa.',
    badge: 'Documentación',
    badgeStyle: 'bg-slate-800 text-slate-300 border-slate-700',
  },
];

function parseFirestoreDate(value) {
  if (!value) return null;
  if (typeof value?.toDate === 'function') {
    const d = value.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function DemoBadge() {
  return (
    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-blue-500/15 text-blue-300 border border-blue-500/30 shrink-0">
      DEMO
    </span>
  );
}

function DonutChartSvg({ segments, total }) {
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let accumulatedPct = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-40 h-40 shrink-0">
        <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="transparent"
            stroke="#1e293b"
            strokeWidth="18"
          />
          {total > 0 &&
            segments.map((seg) => {
              const pct = seg.count / total;
              const strokeLength = pct * circumference;
              const strokeOffset = -accumulatedPct * circumference;
              accumulatedPct += pct;

              if (seg.count === 0) return null;

              return (
                <circle
                  key={seg.id}
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="transparent"
                  stroke={seg.color}
                  strokeWidth="18"
                  strokeDasharray={`${strokeLength} ${circumference}`}
                  strokeDashoffset={strokeOffset}
                  strokeLinecap="butt"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold text-white">{total}</span>
          <span className="text-[11px] text-slate-400">Paquetes</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-3">
        {segments.map((seg) => {
          const pctLabel = total > 0 ? Math.round((seg.count / total) * 100) : 0;
          return (
            <div
              key={seg.id}
              className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="text-xs font-medium text-slate-200 truncate">{seg.label}</span>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xs font-bold text-white">{seg.count}</span>
                <span className="text-[11px] text-slate-400 ml-1.5">({pctLabel}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState('catalog');
  const [rawData, setRawData] = useState({
    destinations: [],
    offers: [],
    aquawoman_retreats: [],
    services: [],
    banners: [],
  });
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  const loadCatalogMetrics = useCallback(async () => {
    setLoading(true);
    setFetchError('');

    try {
      const snapshots = await Promise.all(
        COLLECTIONS.map((colName) => getDocs(collection(db, colName)))
      );

      const nextData = {};
      COLLECTIONS.forEach((colName, idx) => {
        nextData[colName] = snapshots[idx].docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        }));
      });

      setRawData(nextData);
    } catch (err) {
      setFetchError(
        err?.message || 'No se pudieron consultar las métricas del catálogo en Firestore.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalogMetrics();
  }, [loadCatalogMetrics]);

  const metrics = useMemo(() => {
    const now = new Date();
    const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const allItems = [];
    COLLECTIONS.forEach((colName) => {
      rawData[colName].forEach((docItem) => {
        allItems.push({ ...docItem, _collection: colName });
      });
    });

    const readyToSellItems = allItems.filter(
      (item) => item.status === 'published' && item.isActive !== false
    );

    const draftOrPausedItems = allItems.filter(
      (item) => item.status === 'draft' || item.isActive === false
    );

    // Ofertas vigentes vs vencidas (sobre ofertas publicadas y activas)
    const activeOffers = rawData.offers.filter(
      (o) => o.status === 'published' && o.isActive !== false
    );
    let validOffersCount = 0;
    let expiredOffersCount = 0;

    activeOffers.forEach((offer) => {
      const untilDate = parseFirestoreDate(offer.validUntil);
      if (untilDate && untilDate < now) {
        expiredOffersCount += 1;
      } else {
        validOffersCount += 1;
      }
    });

    // Puntaje ponderado de Salud del Catálogo (0 - 100) sobre registros publicados y activos
    let healthScore = 100;
    if (readyToSellItems.length > 0) {
      const itemScores = readyToSellItems.map((item) => {
        const col = item._collection;
        const mediaCount = Array.isArray(item.media) ? item.media.length : 0;
        const hasMediaOk =
          col === 'services' ? mediaCount > 0 || Boolean(item.icon) : mediaCount > 0;

        const descText = String(item.description || item.summary || '').trim();
        const hasDescOk =
          col === 'banners'
            ? Boolean(String(item.ctaTarget || '').trim())
            : descText.length >= 20 || (Array.isArray(item.includes) && item.includes.length > 0);

        if (col === 'offers') {
          const untilDate = parseFirestoreDate(item.validUntil);
          const isDateValid = !untilDate || untilDate >= now;
          return (hasMediaOk ? 40 : 0) + (hasDescOk ? 30 : 0) + (isDateValid ? 30 : 0);
        }

        return (hasMediaOk ? 55 : 0) + (hasDescOk ? 45 : 0);
      });

      const sumScores = itemScores.reduce((acc, val) => acc + val, 0);
      healthScore = Math.round(sumScores / readyToSellItems.length);
    }

    // Inventario por línea de negocio (barras horizontales)
    const countByLine = {
      volume: rawData.destinations.filter((d) => d.businessLine === 'volume').length,
      local: rawData.destinations.filter((d) => d.businessLine === 'local').length,
      southAmerica: rawData.destinations.filter((d) => d.businessLine === 'southAmerica').length,
      margin: rawData.destinations.filter((d) => d.businessLine === 'margin').length,
      offers: rawData.offers.length,
      aquawoman: rawData.aquawoman_retreats.length,
      services: rawData.services.length,
    };

    const inventoryBars = [
      { id: 'volume', label: 'Caribe Todo Incluido', count: countByLine.volume, color: '#38bdf8' },
      { id: 'local', label: 'Escapadas por Colombia', count: countByLine.local, color: '#25D366' },
      { id: 'southAmerica', label: 'Suramérica', count: countByLine.southAmerica, color: '#fbbf24' },
      { id: 'margin', label: 'Destinos Bucket List', count: countByLine.margin, color: '#818cf8' },
      { id: 'offers', label: 'Ofertas y Campañas', count: countByLine.offers, color: '#f43f5e' },
      { id: 'aquawoman', label: 'Aqua Woman', count: countByLine.aquawoman, color: '#c084fc' },
      { id: 'services', label: 'Servicios Adicionales', count: countByLine.services, color: '#94a3b8' },
    ];

    // Visibilidad de precios y monedas (excluyendo banners)
    const commercialItems = [
      ...rawData.destinations,
      ...rawData.offers,
      ...rawData.aquawoman_retreats,
      ...rawData.services,
    ];

    let copFixed = 0;
    let foreignFixed = 0;
    let consultPrice = 0;

    commercialItems.forEach((item) => {
      const hasNumericPrice = typeof item.price === 'number' && Number.isFinite(item.price) && item.price > 0;
      if (!hasNumericPrice) {
        consultPrice += 1;
      } else if (item.currency === 'USD' || item.currency === 'EUR') {
        foreignFixed += 1;
      } else {
        copFixed += 1;
      }
    });

    const priceSegments = [
      { id: 'cop', label: 'Precio fijo en COP', count: copFixed, color: '#25D366' },
      { id: 'fx', label: 'Precio fijo en USD / EUR', count: foreignFixed, color: '#38bdf8' },
      { id: 'consult', label: 'Tarifa "A consultar"', count: consultPrice, color: '#f59e0b' },
    ];

    // Tabla accionable ("Requiere tu atención hoy")
    const alerts = [];

    // 1. Ofertas publicadas vencidas o próximas a vencer (7 días)
    rawData.offers.forEach((offer) => {
      if (offer.status !== 'published' || offer.isActive === false) return;
      const untilDate = parseFirestoreDate(offer.validUntil);
      if (!untilDate) return;

      if (untilDate < now) {
        alerts.push({
          id: `exp-${offer.id}`,
          priority: 'Alta',
          priorityRank: 1,
          title: offer.title || offer.id,
          reason: 'Esta oferta sigue publicada pero su fecha de vigencia ya venció. Actualízala o pásala a borrador.',
          targetRoute: ROUTE_BY_COLLECTION.offers,
        });
      } else if (untilDate <= sevenDaysAhead) {
        const daysLeft = Math.max(1, Math.ceil((untilDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
        alerts.push({
          id: `soon-${offer.id}`,
          priority: 'Alta',
          priorityRank: 2,
          title: offer.title || offer.id,
          reason: `Vence en ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}. Verifica si deseas extender la fecha o preparar el relevo.`,
          targetRoute: ROUTE_BY_COLLECTION.offers,
        });
      }
    });

    // 2. Paquetes en borrador sin galería multimedia
    ['destinations', 'offers', 'aquawoman_retreats', 'banners'].forEach((colName) => {
      rawData[colName].forEach((item) => {
        const mediaCount = Array.isArray(item.media) ? item.media.length : 0;
        if (item.status === 'draft' && mediaCount === 0) {
          alerts.push({
            id: `draft-media-${colName}-${item.id}`,
            priority: 'Media',
            priorityRank: 3,
            title: item.title || item.id,
            reason: 'Está guardado en borrador y aún no tiene fotos ni videos cargados en su galería.',
            targetRoute: ROUTE_BY_COLLECTION[colName],
          });
        }
      });
    });

    // 3. Servicios sin imagen de portada
    rawData.services.forEach((svc) => {
      const mediaCount = Array.isArray(svc.media) ? svc.media.length : 0;
      if (mediaCount === 0) {
        alerts.push({
          id: `svc-img-${svc.id}`,
          priority: 'Media',
          priorityRank: 4,
          title: svc.title || svc.id,
          reason: 'Usa icono vectorial pero no tiene fotografía de portada (recomendada para web y Catálogo de WhatsApp).',
          targetRoute: ROUTE_BY_COLLECTION.services,
        });
      }
    });

    alerts.sort((a, b) => a.priorityRank - b.priorityRank);

    return {
      healthScore,
      readyCount: readyToSellItems.length,
      totalCount: allItems.length,
      validOffersCount,
      expiredOffersCount,
      draftOrPausedCount: draftOrPausedItems.length,
      inventoryBars,
      priceSegments,
      commercialTotal: commercialItems.length,
      alerts,
    };
  }, [rawData]);

  const maxInventoryBar = Math.max(...metrics.inventoryBars.map((b) => b.count), 1);
  const maxDemoRevenue = Math.max(...DEMO_REVENUE_BY_LINE.map((r) => r.value), 1);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Cabecera y Selector de Pestañas */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
            <LayoutDashboard className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Panel Ejecutivo</h1>
            <p className="text-sm text-slate-400 mt-0.5">
              Estado operativo en vivo de tu catálogo digital y proyección del módulo CRM.
            </p>
          </div>
        </div>

        {/* Selector 2 en 1 */}
        <div
          role="tablist"
          aria-label="Vistas del Dashboard"
          className="inline-flex p-1 rounded-2xl bg-slate-900 border border-slate-800 self-start md:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'catalog'}
            onClick={() => setActiveTab('catalog')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'catalog'
                ? 'bg-[#25D366] text-[#04210f]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Activity className="w-4 h-4" aria-hidden="true" />
            <span>Salud del Catálogo</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'crm'}
            onClick={() => setActiveTab('crm')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'crm'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <TrendingUp className="w-4 h-4" aria-hidden="true" />
            <span>CRM Comercial</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-slate-950/60 text-blue-200">
              DEMO
            </span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* PESTAÑA 1: SALUD DEL CATÁLOGO (100% DATOS REALES FIRESTORE)           */}
      {/* ===================================================================== */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-400">
              Datos calculados en tiempo real desde tu base de datos de Viajes Aqua Travel.
            </p>
            <button
              type="button"
              disabled={loading}
              onClick={loadCatalogMetrics}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white hover:border-slate-700 disabled:opacity-50 transition cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Actualizar</span>
            </button>
          </div>

          {fetchError && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-rose-950/50 border border-rose-500/35 text-rose-200 text-xs flex items-center gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              <span>{fetchError}</span>
            </div>
          )}

          {loading ? (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-12 flex items-center justify-center gap-3 text-slate-400 text-sm">
              <Loader2 className="w-5 h-5 animate-spin text-blue-400" aria-hidden="true" />
              <span>Analizando salud del catálogo en Firestore...</span>
            </div>
          ) : (
            <>
              {/* Fila 1: 4 Tarjetas KPI */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* KPI 1: Salud del Catálogo */}
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-400">Salud del Catálogo</span>
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[#25D366] flex items-center justify-center">
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-extrabold text-white">
                        {metrics.healthScore}
                      </span>
                      <span className="text-sm font-semibold text-slate-400">/ 100</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Portadas, textos y vigencias al día
                    </p>
                  </div>
                </div>

                {/* KPI 2: Listos para Vender */}
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-400">Listos para Vender</span>
                    <div className="w-8 h-8 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center">
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-white">
                        {metrics.readyCount}
                      </span>
                      <span className="text-xs text-slate-400">
                        de {metrics.totalCount} registros
                      </span>
                    </div>
                    <p className="text-xs text-emerald-300 mt-1">
                      Publicados y activos en la web
                    </p>
                  </div>
                </div>

                {/* KPI 3: Ofertas Vigentes vs Vencidas */}
                <div
                  className={`rounded-2xl bg-slate-900 border p-5 flex flex-col justify-between gap-3 ${
                    metrics.expiredOffersCount > 0
                      ? 'border-amber-500/50'
                      : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-400">
                      Ofertas Vigentes vs. Vencidas
                    </span>
                    <div
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center ${
                        metrics.expiredOffersCount > 0
                          ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                          : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                      }`}
                    >
                      <Tag className="w-4 h-4" aria-hidden="true" />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-white">
                        {metrics.validOffersCount}
                      </span>
                      <span className="text-xs text-slate-400">vigentes</span>
                      <span className="text-slate-600">·</span>
                      <span
                        className={`text-sm font-bold ${
                          metrics.expiredOffersCount > 0 ? 'text-rose-400' : 'text-slate-400'
                        }`}
                      >
                        {metrics.expiredOffersCount} vencidas
                      </span>
                    </div>
                    <p
                      className={`text-xs mt-1 ${
                        metrics.expiredOffersCount > 0 ? 'text-amber-300' : 'text-slate-400'
                      }`}
                    >
                      {metrics.expiredOffersCount > 0
                        ? 'Hay ofertas publicadas con fecha vencida'
                        : 'Todas las ofertas publicadas están vigentes'}
                    </p>
                  </div>
                </div>

                {/* KPI 4: En Construcción / Pausados */}
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-400">
                      En Construcción / Pausados
                    </span>
                    <div className="w-8 h-8 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center">
                      <PauseCircle className="w-4 h-4" aria-hidden="true" />
                    </div>
                  </div>
                  <div>
                    <span className="text-3xl font-extrabold text-white">
                      {metrics.draftOrPausedCount}
                    </span>
                    <p className="text-xs text-slate-400 mt-1">
                      Borradores o pausados (ocultos al público)
                    </p>
                  </div>
                </div>
              </div>

              {/* Fila 2: 2 Gráficas en SVG + Tailwind */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Gráfica 1: Inventario por Línea de Negocio */}
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-blue-400" aria-hidden="true" />
                      <h2 className="text-sm font-bold text-white">
                        Inventario por Línea de Negocio
                      </h2>
                    </div>
                    <span className="text-xs text-slate-400">Total por colección</span>
                  </div>

                  <div className="space-y-3">
                    {metrics.inventoryBars.map((bar) => {
                      const widthPct = Math.max(4, Math.round((bar.count / maxInventoryBar) * 100));
                      return (
                        <div key={bar.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-300">{bar.label}</span>
                            <span className="font-bold text-white">{bar.count}</span>
                          </div>
                          <svg
                            viewBox="0 0 100 6"
                            preserveAspectRatio="none"
                            className="w-full h-2.5 rounded-full overflow-hidden bg-slate-950"
                            aria-hidden="true"
                          >
                            <rect
                              x="0"
                              y="0"
                              width={bar.count === 0 ? 0 : widthPct}
                              height="6"
                              rx="3"
                              fill={bar.color}
                            />
                          </svg>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Gráfica 2: Visibilidad de Precios y Monedas (Dona SVG) */}
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 flex flex-col justify-between gap-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PieChart className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                      <h2 className="text-sm font-bold text-white">
                        Visibilidad de Precios y Monedas
                      </h2>
                    </div>
                    <span className="text-xs text-slate-400">Catálogo comercial</span>
                  </div>

                  <DonutChartSvg
                    segments={metrics.priceSegments}
                    total={metrics.commercialTotal}
                  />
                </div>
              </div>

              {/* Fila 3: Tabla Accionable ("Requiere tu atención hoy") */}
              <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-white">Requiere tu atención hoy</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Recomendaciones automáticas para mantener tu vitrina impecable.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-950 border border-slate-800 text-slate-300">
                    {metrics.alerts.length}{' '}
                    {metrics.alerts.length === 1 ? 'pendiente' : 'pendientes'}
                  </span>
                </div>

                {metrics.alerts.length === 0 ? (
                  <div className="p-8 flex flex-col sm:flex-row items-center justify-center gap-3 text-center sm:text-left">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[#25D366] flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">
                        Tu catálogo está al día y listo para vender
                      </p>
                      <p className="text-xs text-slate-400">
                        No hay ofertas vencidas ni paquetes incompletos pendientes por revisar.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
                          <th className="py-3 px-5">Prioridad</th>
                          <th className="py-3 px-5">Paquete / Servicio</th>
                          <th className="py-3 px-5">Qué recomendamos hacer</th>
                          <th className="py-3 px-5 text-right">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80 text-xs">
                        {metrics.alerts.map((alert) => (
                          <tr key={alert.id} className="hover:bg-slate-800/35 transition-colors">
                            <td className="py-3.5 px-5 whitespace-nowrap">
                              <span
                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                                  alert.priority === 'Alta'
                                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                }`}
                              >
                                {alert.priority}
                              </span>
                            </td>
                            <td className="py-3.5 px-5 font-semibold text-white whitespace-nowrap">
                              {alert.title}
                            </td>
                            <td className="py-3.5 px-5 text-slate-300 leading-relaxed max-w-xl">
                              {alert.reason}
                            </td>
                            <td className="py-3.5 px-5 text-right whitespace-nowrap">
                              <Link
                                to={alert.targetRoute}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-blue-500/60 text-blue-300 hover:text-white font-semibold transition"
                              >
                                <span>Revisar</span>
                                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* PESTAÑA 2: CRM COMERCIAL (VISTA DEMO — ILUSTRATIVA)                   */}
      {/* ===================================================================== */}
      {activeTab === 'crm' && (
        <div className="space-y-6">
          {/* Banner superior destacado */}
          <div className="rounded-2xl bg-blue-950/40 border border-blue-500/35 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-400/30 text-blue-300 flex items-center justify-center shrink-0">
                <Info className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-blue-300">
                    Vista Demo Ilustrativa
                  </span>
                  <DemoBadge />
                </div>
                <p className="text-sm text-slate-200 mt-1 leading-relaxed">
                  VISTA DEMO — Datos ilustrativos de los últimos 90 días. Así funcionará tu CRM
                  comercial cuando lo conectemos a tu operación.
                </p>
              </div>
            </div>
          </div>

          {/* Fila 1: 4 Tarjetas KPI Demo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-400">Chats nuevos (Mes)</span>
                <DemoBadge />
              </div>
              <div className="flex items-end justify-between gap-2">
                <div>
                  <span className="text-3xl font-extrabold text-white">118</span>
                  <p className="text-xs text-slate-400 mt-1">Conversaciones por WhatsApp</p>
                </div>
                <MessageSquare className="w-5 h-5 text-blue-400 shrink-0" aria-hidden="true" />
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-400">
                  Tiempo de 1ra Respuesta
                </span>
                <DemoBadge />
              </div>
              <div className="flex items-end justify-between gap-2">
                <div>
                  <span className="text-3xl font-extrabold text-white">11 min</span>
                  <p className="text-xs text-blue-300 mt-1">Meta &lt; 15 min</p>
                </div>
                <Clock className="w-5 h-5 text-cyan-400 shrink-0" aria-hidden="true" />
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-400">Valor en Negociación</span>
                <DemoBadge />
              </div>
              <div className="flex items-end justify-between gap-2">
                <div>
                  <span className="text-3xl font-extrabold text-white">$164M COP</span>
                  <p className="text-xs text-slate-400 mt-1">38 cotizaciones abiertas</p>
                </div>
                <DollarSign className="w-5 h-5 text-blue-400 shrink-0" aria-hidden="true" />
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-400">
                  Clientes Recurrentes y Reseñas
                </span>
                <DemoBadge />
              </div>
              <div className="flex items-end justify-between gap-2">
                <div>
                  <span className="text-3xl font-extrabold text-white">24%</span>
                  <p className="text-xs text-slate-400 mt-1">
                    recompra · 92% reseñas solicitadas en Google
                  </p>
                </div>
                <Users className="w-5 h-5 text-cyan-400 shrink-0" aria-hidden="true" />
              </div>
            </div>
          </div>

          {/* Fila 2: 2 Gráficas Demo en SVG + Tailwind */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Embudo Comercial WhatsApp */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-blue-400" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-white">Embudo Comercial WhatsApp</h2>
                </div>
                <DemoBadge />
              </div>

              <div className="space-y-4">
                {DEMO_FUNNEL.map((step, idx) => {
                  const barColors = ['#3b82f6', '#0ea5e9', '#38bdf8', '#60a5fa'];
                  return (
                    <div key={step.stage} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-200">{step.stage}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">{step.count}</span>
                          <span className="text-[11px] text-slate-400">({step.conversion})</span>
                        </div>
                      </div>
                      <svg
                        viewBox="0 0 100 8"
                        preserveAspectRatio="none"
                        className="w-full h-3 rounded-lg overflow-hidden bg-slate-950"
                        aria-hidden="true"
                      >
                        <rect
                          x="0"
                          y="0"
                          width={step.widthPct}
                          height="8"
                          rx="4"
                          fill={barColors[idx] || '#3b82f6'}
                        />
                      </svg>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Ingresos Potenciales por Línea */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-cyan-400" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-white">
                    Ingresos Potenciales por Línea (COP)
                  </h2>
                </div>
                <DemoBadge />
              </div>

              <div className="space-y-4">
                {DEMO_REVENUE_BY_LINE.map((line) => {
                  const widthPct = Math.round((line.value / maxDemoRevenue) * 100);
                  return (
                    <div key={line.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-200">{line.label}</span>
                        <span className="font-bold text-blue-300">{line.amountLabel}</span>
                      </div>
                      <svg
                        viewBox="0 0 100 8"
                        preserveAspectRatio="none"
                        className="w-full h-3 rounded-lg overflow-hidden bg-slate-950"
                        aria-hidden="true"
                      >
                        <rect
                          x="0"
                          y="0"
                          width={widthPct}
                          height="8"
                          rx="4"
                          fill="#38bdf8"
                        />
                      </svg>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Fila 3: Agenda Operativa Demo */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CalendarClock className="w-4 h-4 text-blue-400" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-bold text-white">Recordatorios de esta semana</h2>
                  <p className="text-xs text-slate-400">
                    Ejemplo de seguimiento automatizado de cobros, trámites y post-venta.
                  </p>
                </div>
              </div>
              <DemoBadge />
            </div>

            <ul className="divide-y divide-slate-800/80">
              {DEMO_AGENDA.map((item) => (
                <li
                  key={item.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-800/30 transition-colors"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-white">{item.client}</p>
                    <p className="text-xs text-slate-300">{item.task}</p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold border self-start sm:self-center shrink-0 ${item.badgeStyle}`}
                  >
                    {item.badge}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}