import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { currentUser, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B1220] text-slate-300 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-blue-400" aria-hidden="true" />
        <p className="text-sm font-medium">Verificando permisos de administrador...</p>
      </div>
    );
  }

  // Sin sesión, o con sesión sin rol admin, se envía al login (nunca a "/"):
  // allí se explica el motivo y se puede reintentar la verificación o cambiar de cuenta.
  // Login solo redirige al panel cuando isAdmin === true, por lo que no hay bucle.
  if (!currentUser || !isAdmin) {
    return (
      <Navigate
        to="/admin/login"
        replace
        state={{ from: location, reason: currentUser ? 'forbidden' : 'unauthenticated' }}
      />
    );
  }

  return children;
}
