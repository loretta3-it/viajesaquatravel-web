import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import LayoutShell from './components/layout/LayoutShell';
import Home from './pages/Home';
import About from './pages/About';
import Services from './pages/Services';
import BlackFriday from './pages/BlackFriday';
import AquaWoman from './pages/AquaWoman';
import Terms from './pages/Terms';
import Privacy from './pages/Privacy';
import Login from './components/admin/Login';
import ProtectedRoute from './components/admin/ProtectedRoute';
import AdminLayout from './components/layout/admin/AdminLayout';
import DataMigrator from './components/layout/admin/DataMigrator';

import ResourceManager from './pages/admin/ResourceManager';
import PromoButtonSettings from './pages/admin/PromoButtonSettings';
import AgencySettings from './pages/admin/AgencySettings';
import HelpCenter from './pages/admin/HelpCenter';
import Dashboard from './pages/admin/Dashboard';

export default function App() {
  // Cambiar a true temporalmente solo en localhost cuando necesites correr una migración
const ENABLE_MIGRATOR = false;
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/"
            element={
              <LayoutShell>
                <Home />
              </LayoutShell>
            }
          />
          <Route
            path="/nosotros"
            element={
              <LayoutShell>
                <About />
              </LayoutShell>
            }
          />
          <Route
            path="/servicios"
            element={
              <LayoutShell>
                <Services />
              </LayoutShell>
            }
          />
          <Route
            path="/ofertas"
            element={
              <LayoutShell>
                <BlackFriday />
              </LayoutShell>
            }
          />
          <Route path="/black-friday" element={<Navigate to="/ofertas" replace />} />
          <Route
            path="/aquawoman"
            element={
              <LayoutShell>
                <AquaWoman />
              </LayoutShell>
            }
          />
          <Route
            path="/terminos"
            element={
              <LayoutShell>
                <Terms />
              </LayoutShell>
            }
          />
          <Route
            path="/privacidad"
            element={
              <LayoutShell>
                <Privacy />
              </LayoutShell>
            }
          />

          <Route path="/admin/login" element={<Login />} />
          {/* Rutas protegidas del CMS Beta */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="destinations" element={<ResourceManager key="destinations" collectionName="destinations" />} />
          <Route path="offers" element={<ResourceManager key="offers" collectionName="offers" />} />
          <Route path="aquawoman" element={<ResourceManager key="aquawoman_retreats" collectionName="aquawoman_retreats" />} />
          <Route path="services" element={<ResourceManager key="services" collectionName="services" />} />
          <Route path="banners" element={<ResourceManager key="banners" collectionName="banners" />} />
          <Route path="promo-button" element={<PromoButtonSettings />} />
          <Route path="agency" element={<AgencySettings />} />
          <Route path="help" element={<HelpCenter />} />
          <Route
            path="migrator"
            element={
              import.meta.env.DEV && ENABLE_MIGRATOR ? (
                <DataMigrator />
              ) : (
                <Navigate to="/admin/destinations" replace />
              )
            }
          />
        </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}