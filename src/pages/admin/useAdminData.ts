import { useCallback, useEffect, useState } from 'react';
import { api, getAdminToken, isAdminAuthError, setAdminToken, type AdminDashboardResponse } from '../../lib/api';
import { useApp } from '../../lib/router';

export function useAdminData() {
  const { navigate } = useApp();
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    const token = getAdminToken();
    if (!token) {
      navigate('/admin/login');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.adminDashboard();
      setData(res);
    } catch (err) {
      if (isAdminAuthError(err)) {
        setAdminToken(null);
        navigate('/admin/login');
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal memuat data admin.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, error, reload };
}
