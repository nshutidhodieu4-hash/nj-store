import { useCallback, useEffect, useState } from 'react';
import { AdminUser, AuthStatusResponse } from './types.ts';
import { apiRequest, setCsrfToken, setUnauthorizedHandler } from './lib/api.ts';
import { Storefront } from './components/Storefront.tsx';
import { AdminAuthGate } from './components/AdminAuthGate.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';

function isAdminPath(): boolean {
  return window.location.pathname.startsWith('/admin');
}

export default function App() {
  const [view, setView] = useState<'store' | 'admin'>(() =>
    isAdminPath() ? 'admin' : 'store'
  );
  const [authLoading, setAuthLoading] = useState(true);
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const [envManaged, setEnvManaged] = useState(false);

  const checkAuthStatus = useCallback(async () => {
    setAuthLoading(true);
    try {
      const status = await apiRequest<AuthStatusResponse>('/api/admin/auth/status');
      setSetupRequired(status.setupRequired);
      setEnvManaged(status.envManaged);
      if (status.authenticated && status.admin && status.csrfToken) {
        setAdmin(status.admin);
        setCsrfToken(status.csrfToken);
      } else {
        setAdmin(null);
        setCsrfToken(null);
      }
    } catch {
      setAdmin(null);
      setCsrfToken(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAdmin(null);
      setCsrfToken(null);
    });
    checkAuthStatus();

    const onPopState = () => {
      setView(isAdminPath() ? 'admin' : 'store');
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      setUnauthorizedHandler(null);
    };
  }, [checkAuthStatus]);

  const navigate = (nextView: 'store' | 'admin') => {
    const targetPath = nextView === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setView(nextView);
    if (nextView === 'admin') {
      checkAuthStatus();
    }
  };

  const handleAuthenticated = (nextAdmin: AdminUser, csrfToken: string) => {
    setAdmin(nextAdmin);
    setCsrfToken(csrfToken);
    setSetupRequired(false);
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/admin/auth/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless
    }
    setAdmin(null);
    setCsrfToken(null);
    checkAuthStatus();
  };

  if (view === 'store') {
    return <Storefront onOpenAdmin={() => navigate('admin')} />;
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0D0D0F] text-[#FAF9F6] flex flex-col items-center justify-center gap-3">
        <span className="font-serif text-2xl tracking-[0.22em]">NJ STORE</span>
        <span className="text-xs text-[#B8933F]">Verifying administrator session...</span>
      </div>
    );
  }

  if (!admin) {
    return (
      <AdminAuthGate
        setupRequired={setupRequired}
        envManaged={envManaged}
        onAuthenticated={handleAuthenticated}
        onBackToStore={() => navigate('store')}
      />
    );
  }

  return (
    <AdminDashboard
      admin={admin}
      onLogout={handleLogout}
      onViewStore={() => navigate('store')}
    />
  );
}
