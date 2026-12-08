import { Helmet } from 'react-helmet-async';
import { useLocation } from 'react-router-dom';
import { pageTitle } from '@/lib/page-titles';

/** Fixe le titre de l'onglet selon la route (document 15 §31). À placer dans le routeur, avant les routes. */
export function RouteTitle() {
  const { pathname } = useLocation();
  const title = pageTitle(pathname);
  if (!title) return null;
  return (
    <Helmet>
      <title>{title}</title>
    </Helmet>
  );
}
