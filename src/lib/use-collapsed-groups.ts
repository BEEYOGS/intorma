import { useCallback, useEffect, useState } from 'react';
import {
  isGroupCollapsed,
  readCollapsedGroups,
  toggleCollapsedGroup,
  withGroupExpanded,
  writeCollapsedGroups,
  type CollapsedGroups,
} from './nav-groups';

/**
 * Hook bersama untuk grup navigasi yang bisa dilipat (sidebar admin dan
 * drawer pelanggan). Status disimpan per kunci localStorage; grup yang memuat
 * halaman aktif otomatis terbuka saat rute berpindah.
 */
export function useCollapsedGroups(
  storageKey: string,
  groups: readonly string[],
  activeGroup?: string | null,
) {
  const [collapsed, setCollapsed] = useState<CollapsedGroups>(() =>
    readCollapsedGroups(storageKey, groups),
  );

  useEffect(() => {
    writeCollapsedGroups(storageKey, collapsed);
  }, [collapsed, storageKey]);

  useEffect(() => {
    if (!activeGroup) return;
    setCollapsed((current) => withGroupExpanded(current, activeGroup));
  }, [activeGroup]);

  const toggle = useCallback((group: string) => {
    setCollapsed((current) => toggleCollapsedGroup(current, group));
  }, []);

  const isCollapsed = useCallback(
    (group: string) => isGroupCollapsed(collapsed, group),
    [collapsed],
  );

  return { collapsed, toggle, isCollapsed };
}
