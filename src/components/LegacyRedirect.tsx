import { Navigate, useLocation } from 'react-router-dom';

/** Ancienne adresse encore présente dans des favoris : redirige en conservant ?tab=… et l'ancre. */
export default function LegacyRedirect({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={`${to}${search}${hash}`} replace />;
}
