import { useState } from 'react';
import {
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  DollarSign,
  Eye,
  FileEdit,
  Hash,
  Image as ImageIcon,
  LifeBuoy,
  PauseCircle,
  Sparkles,
} from 'lucide-react';

const STATUS_CARDS = [
  {
    id: 'published',
    title: 'Publicado',
    badge: 'Visible en la web',
    description:
      'El paquete, oferta o retiro está activo y visible para todos los visitantes en viajesaquatravel.com. Requiere al menos una imagen o video en su galería (excepto Servicios con icono).',
    icon: Eye,
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    iconClass: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    id: 'draft',
    title: 'Borrador',
    badge: 'Oculto al público',
    description:
      'Ideal para paquetes en construcción o incompletos (por ejemplo, cuando aún faltan fotos o tarifas). Puedes guardar tus avances con tranquilidad y publicarlo cuando esté listo.',
    icon: FileEdit,
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    iconClass: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
  {
    id: 'paused',
    title: 'Pausado',
    badge: 'Oculto temporalmente',
    description:
      'Usa esta opción (desmarcando "Registro activo") cuando un paquete ya está terminado pero no tiene cupos o salió de temporada. Se oculta del sitio sin perder fotos, textos ni historial.',
    icon: PauseCircle,
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
    iconClass: 'text-slate-300 bg-slate-800/80 border-slate-700',
  },
];

const SKU_PREFIXES = [
  {
    prefix: 'vol-',
    line: 'Volumen / Caribe y Américas',
    detail: 'Destinos internacionales de alta rotación (ej. vol-01 Punta Cana). Próximo nuevo: vol-08.',
  },
  {
    prefix: 'loc-',
    line: 'Local / Colombia',
    detail: 'Destinos nacionales (ej. loc-01 San Andrés). Próximo nuevo: loc-06.',
  },
  {
    prefix: 'sa-',
    line: 'Suramérica + ISO país (3 letras)',
    detail:
      'Ej. sa-arg-01, sa-bra-01, sa-bol-01, sa-chl-01. Nota: Perú conserva su código histórico vol-07, pero futuros planes en Perú usarán sa-per-01.',
  },
  {
    prefix: 'mar-',
    line: 'Margen / Bucket List',
    detail: 'Grandes viajes internacionales (ej. mar-01 Japón, mar-07 Dubái). Próximo nuevo: mar-10.',
  },
  {
    prefix: 'bf- / of-',
    line: 'Ofertas + código IATA o país',
    detail:
      'bf- para Black Days (ej. bf-puj-01, bf-adz-01). Para nuevas promociones generales usar of- + destino + consecutivo (ej. of-ctg-01).',
  },
  {
    prefix: 'aw-',
    line: 'Aqua Woman Experience',
    detail: 'Retiros exclusivos femeninos (ej. aw-01, aw-cancun).',
  },
  {
    prefix: 'svc-',
    line: 'Servicios Adicionales',
    detail: 'Visas, asistencia médica y SIM (svc-visas, svc-asistencia, svc-sim).',
  },
];

const QUICK_GUIDES = [
  {
    id: 'prices',
    title: 'Cómo actualizar precios o dejar un destino en "A consultar"',
    subtitle: 'Tarifas en COP, USD o EUR y etiquetas personalizadas',
    icon: DollarSign,
    iconColor: 'text-emerald-400',
    steps: [
      'Entra a Destinos, Ofertas o Aqua Woman en el menú lateral y haz clic en el botón de editar (lápiz azul) del paquete que deseas actualizar.',
      'En el campo "Precio numérico", puedes escribir el valor con puntos o sin ellos (por ejemplo: 1.999.000 o 1999000) y seleccionar la moneda correcta (COP, USD o EUR).',
      'Si prefieres no mostrar un precio fijo, deja el campo "Precio numérico" completamente vacío: el sistema mostrará automáticamente la etiqueta "A consultar" (o el texto que escribas en "Etiqueta de precio").',
      'En Ofertas, si deseas quitar el precio tachado anterior o la fecha de vencimiento, simplemente borra el contenido de "Precio anterior" o "Válido hasta" y guarda.',
    ],
  },
  {
    id: 'media',
    title: 'Cómo subir y ordenar fotos o videos en la galería',
    subtitle: 'Portada principal, formatos permitidos y velocidad en celulares',
    icon: ImageIcon,
    iconColor: 'text-blue-400',
    steps: [
      'Dentro del editor de cualquier paquete, baja hasta la sección "Galería Multimedia" y haz clic en "Seleccionar archivos" para subir desde tu computador o celular.',
      'Formatos permitidos: imágenes JPG, PNG, WEBP o AVIF (máximo 10 MB) y videos MP4 o WEBM (máximo 50 MB). Por seguridad, los archivos SVG están bloqueados.',
      'El elemento #1 (etiquetado como "Portada") es la foto principal que aparece en las tarjetas de la web. Usa las flechas de subir y bajar para cambiar el orden cuando quieras.',
      'Recomendación clave: sube fotos horizontales y ligeras (idealmente menores a 1 MB o en formato WEBP/JPG) para que la página cargue rápido en los celulares de tus clientes.',
    ],
  },
  {
    id: 'promo-button',
    title: 'Cómo editar el Botón Promocional del menú',
    subtitle: 'Cambia texto, colores, animación y visibilidad en segundos',
    icon: Sparkles,
    iconColor: 'text-amber-400',
    steps: [
      'Ingresa a "Botón Promocional" en la sección Configuración del menú lateral.',
      'Cambia el "Texto del botón" según tu campaña activa (por ejemplo: Black Friday Ofertas, Semana Santa, Ofertas de Temporada) y verifica la "Ruta de destino" (normalmente /ofertas).',
      'Elige una de las paletas predefinidas (Ámbar Oficial, Esmeralda, Azul Aqua, Rojo Black Days o Morado AquaWoman) o personaliza los colores manualmente.',
      'Usa la "Vista previa en vivo" superior para confirmar cómo se verá en la web. Si no tienes campaña activa, desmarca "Mostrar botón en el Navbar público" y haz clic en "Guardar cambios".',
    ],
  },
  {
    id: 'agency',
    title: 'Cómo actualizar datos de contacto, horarios, redes y reseñas',
    subtitle: 'Información sincronizada en el pie de página, Nosotros y WhatsApp',
    icon: Building2,
    iconColor: 'text-purple-400',
    steps: [
      'Ingresa a "Agencia y Reseñas" en el menú lateral.',
      'En "Datos de Contacto y Oficina" puedes modificar teléfono, número de WhatsApp (solo dígitos con indicativo 57), correo, dirección física, horarios y enlaces de Facebook, Instagram y TikTok.',
      'En "Reseñas y Perfil de Negocio en Google", pega el enlace oficial de tu perfil de Google Business para que los clientes puedan consultar y dejar reseñas verificadas.',
      'Cada bloque tiene su propio botón de guardado. Los cambios se reflejan en tiempo real en todo el sitio público.',
    ],
  },
  {
    id: 'sku-codes',
    title: 'Cómo funcionan los códigos (ID / SKU) y cómo crear uno nuevo',
    subtitle: 'Estándar de trazabilidad entre la página web y el Catálogo de WhatsApp',
    icon: Hash,
    iconColor: 'text-cyan-400',
    steps: [
      'Por qué existen los códigos: cada producto tiene un código único (ID) que conecta 1 a 1 la página web con el campo "Código del artículo (SKU)" en WhatsApp Business.',
      'Qué significa cada prefijo: utiliza la tabla de referencia inferior para asignar el prefijo correcto según la línea de negocio antes de guardar un paquete nuevo.',
      'Regla de oro al crear uno nuevo: escribe siempre en minúsculas, sin espacios, sin tildes ni ñ (usa guiones -) y nunca reutilices un código antiguo si ya se compartió en campañas.',
    ],
    skuTable: SKU_PREFIXES,
  },
];

export default function HelpCenter() {
  const [openGuideId, setOpenGuideId] = useState('prices');

  const toggleGuide = (id) => {
    setOpenGuideId((prev) => (prev === id ? '' : id));
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Encabezado */}
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
          <BookOpen className="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">Guía de Uso del CMS</h1>
          <p className="text-sm text-slate-400 mt-1">
            Manual rápido para administrar destinos, ofertas, retiros Aqua Woman y configuración de
            Viajes Aqua Travel sin complicaciones.
          </p>
        </div>
      </div>

      {/* Sección 1: Estados de un paquete */}
      <section className="space-y-4">
        <div>
          <h2 className="text-base font-bold text-white">Estados de un paquete</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Controla qué ven tus clientes en la web sin necesidad de borrar información.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {STATUS_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center ${card.iconClass}`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${card.badgeClass}`}
                    >
                      {card.badge}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-white">{card.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-300">{card.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Sección 2: Guías rápidas paso a paso */}
      <section className="space-y-4">
        <div>
          <h2 className="text-base font-bold text-white">Guías rápidas paso a paso</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Haz clic en cada tema para ver las instrucciones detalladas.
          </p>
        </div>

        <div className="space-y-3">
          {QUICK_GUIDES.map((guide) => {
            const Icon = guide.icon;
            const isOpen = openGuideId === guide.id;

            return (
              <div
                key={guide.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleGuide(guide.id)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-800/40 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0">
                      <Icon className={`w-4 h-4 ${guide.iconColor}`} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white">{guide.title}</p>
                      <p className="text-xs text-slate-400 truncate">{guide.subtitle}</p>
                    </div>
                  </div>

                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-white' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 pt-3 border-t border-slate-800/80 bg-slate-950/40 space-y-4">
                    <ol className="space-y-2.5">
                      {guide.steps.map((step, index) => (
                        <li key={index} className="flex items-start gap-3 text-xs text-slate-300">
                          <span className="w-5 h-5 rounded-full bg-slate-800 border border-slate-700 text-slate-200 font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                            {index + 1}
                          </span>
                          <span className="leading-relaxed">{step}</span>
                        </li>
                      ))}
                    </ol>

                    {guide.skuTable && (
                      <div className="rounded-xl border border-slate-800 overflow-hidden bg-slate-900/70">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-slate-800 bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400">
                                <th className="py-2.5 px-3.5">Prefijo</th>
                                <th className="py-2.5 px-3.5">Línea de negocio</th>
                                <th className="py-2.5 px-3.5">Uso y ejemplos</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80 text-slate-300">
                              {guide.skuTable.map((row) => (
                                <tr key={row.prefix} className="hover:bg-slate-800/30">
                                  <td className="py-2.5 px-3.5 font-mono font-bold text-cyan-300 whitespace-nowrap">
                                    {row.prefix}
                                  </td>
                                  <td className="py-2.5 px-3.5 font-semibold text-white whitespace-nowrap">
                                    {row.line}
                                  </td>
                                  <td className="py-2.5 px-3.5 leading-relaxed">{row.detail}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Sección 3: Tarjeta de Soporte Loretta */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-2xl bg-[#25D366]/10 border border-[#25D366]/30 text-[#25D366] flex items-center justify-center shrink-0">
            <LifeBuoy className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-white">Soporte Directo Loretta</h2>
            <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
              ¿Tienes dudas creando una nueva oferta, subiendo material de Aqua Woman o necesitas un
              ajuste especial en tu sitio? Escríbenos directamente por nuestro canal de soporte para
              acompañarte paso a paso.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-emerald-300 shrink-0">
          <CheckCircle2 className="w-4 h-4 text-[#25D366]" aria-hidden="true" />
          <span>Acompañamiento activo</span>
        </div>
      </section>
    </div>
  );
}