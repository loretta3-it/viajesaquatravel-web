import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Briefcase,
  Building2,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Sparkles,
  Tag,
  X,
  BookOpen,
  
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';


const NAV_GROUPS = [
  {
    title: 'Resumen',
    items: [
      { to: '/admin/dashboard', label: 'Inicio / Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    title: 'Catálogo y Contenido',
    items: [
      { to: '/admin/destinations', label: 'Destinos', icon: Map },
      { to: '/admin/offers', label: 'Ofertas', icon: Tag },
      { to: '/admin/aquawoman', label: 'Aqua Woman', icon: Heart },
      { to: '/admin/services', label: 'Servicios', icon: Briefcase },
      { to: '/admin/banners', label: 'Banners Hero', icon: ImageIcon },
      
    ],
  },
  {
    title: 'Configuración',
    items: [
      { to: '/admin/promo-button', label: 'Botón Promocional', icon: Sparkles },
      { to: '/admin/agency', label: 'Agencia y Reseñas', icon: Building2 },
      // { to: '/admin/migrator', label: 'Migrador V3', icon: Database },
      { to: '/admin/help', label: 'Guía de Uso', icon: BookOpen },
    ],
  },
  
];

export default function AdminLayout() {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  const renderNavLinks = (onNavigate) => (
    <div className="space-y-6">
      {NAV_GROUPS.map((group) => (
        <div key={group.title} className="space-y-1.5">
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {group.title}
          </p>
          <nav className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                      isActive
                        ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B1220] text-slate-100 flex flex-col lg:flex-row">
      {/* Barra superior móvil */}
      <header className="lg:hidden sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src="/logo-circle.png" alt="Logo" className="w-8 h-8 object-contain" />
          <div>
            <p className="text-sm font-bold text-white leading-tight">Aqua Travel CMS</p>
            <p className="text-[11px] text-slate-400">Panel Administrativo</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label="Abrir menú de administración"
          className="p-2 rounded-lg bg-slate-800 text-slate-200 hover:text-white cursor-pointer"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Menú desplegable móvil */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-slate-900 border-b border-slate-800 p-4 space-y-6">
          {renderNavLinks(() => setMobileMenuOpen(false))}
          <div className="pt-4 border-t border-slate-800 flex items-center justify-between gap-3">
            <Link
              to="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400 hover:text-blue-300"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ver sitio público</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-950/50 border border-rose-500/30 text-rose-300 text-xs font-semibold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Salir</span>
            </button>
          </div>
        </div>
      )}

      {/* Sidebar escritorio */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-slate-900 border-r border-slate-800 min-h-screen sticky top-0 h-screen">
        <div className="p-5 border-b border-slate-800 flex items-center gap-3">
          <img src="/logo-circle.png" alt="Logo" className="w-9 h-9 object-contain" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">Aqua Travel CMS</p>
            <p className="text-[11px] text-slate-400 truncate">
              {currentUser?.email || 'Administrador'}
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">{renderNavLinks(undefined)}</div>

        <div className="p-4 border-t border-slate-800 space-y-2">
          <Link
            to="/"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600 text-xs font-semibold transition"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ver sitio público</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 hover:bg-rose-900/50 text-xs font-semibold transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Contenido principal */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
        <Outlet />
      </main>
    </div>
  );
}