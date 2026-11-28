import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Loader2, Lock, LogOut, Mail, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const DEFAULT_ADMIN_PATH = '/admin/destinations';

function resolveAdminTarget(location) {
  const from = location.state?.from?.pathname;
  return typeof from === 'string' && from.startsWith('/admin') && from !== '/admin/login'
    ? from
    : DEFAULT_ADMIN_PATH;
}

function mapAuthError(error) {
  switch (error?.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'Credenciales inválidas. Verifica tu correo y contraseña.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos fallidos. Espera unos minutos e inténtalo de nuevo.';
    case 'auth/user-disabled':
      return 'Esta cuenta está deshabilitada.';
    case 'auth/network-request-failed':
      return 'Sin conexión con Firebase. Revisa tu internet e inténtalo de nuevo.';
    default:
      // Errores de configuración (API key restringida, dominio no autorizado, etc.)
      // no deben disfrazarse de "credenciales inválidas".
      return `No se pudo iniciar sesión (${error?.code || 'error desconocido'}). Revisa la configuración de Firebase Auth del dominio.`;
  }
}

export default function Login() {
  const { currentUser, isAdmin, loading, login, logout, refreshClaims } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const adminTarget = resolveAdminTarget(location);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [recheckBusy, setRecheckBusy] = useState(false);

  // Si ya está autenticado y tiene rol admin, redirige directo al panel
  if (!loading && currentUser && isAdmin) {
    return <Navigate to={adminTarget} replace />;
  }

  const showForbiddenPanel = !loading && Boolean(currentUser) && !isAdmin;

  const handleRecheck = async () => {
    setError('');
    setRecheckBusy(true);
    try {
      const ok = await refreshClaims();
      if (!ok) setError('Tu cuenta sigue sin el rol de administrador. Contacta a la fundadora para asignarlo.');
    } finally {
      setRecheckBusy(false);
    }
  };

  const handleLogout = async () => {
    setError('');
    try {
      await logout();
    } catch {
      setError('No se pudo cerrar la sesión. Recarga la página e inténtalo de nuevo.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const result = await login(email.trim(), password);

      if (result.isAdmin) {
        navigate(adminTarget, { replace: true });
      } else {
        // No dejar abierta una sesión sin privilegios en el navegador.
        await logout();
        setError('Esta cuenta no tiene permisos de administrador asignados.');
      }
    } catch (err) {
      console.error('[Login] Error de autenticación:', err?.code || err);
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1220] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <img
            src="/logo-circle.png"
            alt="Viajes Aqua Travel"
            className="w-16 h-16 object-contain"
          />
          <div>
            <h1 className="text-2xl font-bold text-white">Aqua Travel CMS</h1>
            <p className="text-sm text-slate-400 mt-1">
              Acceso exclusivo para administración del catálogo
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/35 text-rose-200 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {showForbiddenPanel && (
          <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-100 text-xs space-y-3">
            <p>
              La sesión <strong>{currentUser?.email}</strong> está activa pero no tiene el rol de
              administrador. Si acabas de recibirlo, reintenta la verificación.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleRecheck}
                disabled={recheckBusy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-semibold transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${recheckBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Reintentar verificación</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Correo electrónico
            </label>
            <div className="relative">
              <Mail
                className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@viajesaquatravel.com"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || loading}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#25D366] hover:bg-[#1DA851] disabled:opacity-50 text-[#04210f] font-bold text-sm transition cursor-pointer"
          >
            {submitting || loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Verificando acceso...</span>
              </>
            ) : (
              <span>Ingresar al panel</span>
            )}
          </button>
        </form>

        <div className="pt-2 border-t border-slate-800 text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Volver al sitio público</span>
          </Link>
        </div>
      </div>
    </div>
  );
}