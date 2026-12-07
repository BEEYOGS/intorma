import { useEffect } from 'react';
import { applyRouteMetaForPath } from './route-head';

export { applyRouteMeta } from './route-head';

/** Sinkronkan metadata setiap pathname berubah. */
export function useRouteMeta(pathname: string): void {
  useEffect(() => {
    applyRouteMetaForPath(pathname);
  }, [pathname]);
}
