import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Spinner from './Spinner.jsx';

function FullPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center text-indigo-600">
      <Spinner className="size-8" />
    </div>
  );
}

/** Pages that need a logged-in user. Others are sent to the login page and back afterwards. */
export function RequireAuth() {
  const { isAuthenticated, checking } = useAuth();
  const location = useLocation();

  if (checking) return <FullPageLoader />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Pages only admins may see. */
export function RequireAdmin() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}

/**
 * Login and register pages: a logged-in user has no business here.
 * Once logged in, send them back to the page they originally asked for (if any).
 */
export function PublicOnly() {
  const { isAuthenticated, isAdmin, checking } = useAuth();
  const location = useLocation();

  if (checking) return <FullPageLoader />;
  if (isAuthenticated) {
    const wantedPage = location.state?.from?.pathname;
    return <Navigate to={wantedPage ?? (isAdmin ? '/admin' : '/')} replace />;
  }
  return <Outlet />;
}