import { useCallback, useEffect, useState } from 'react';
import { api, getAdminToken, setAdminToken, type AdminDashboardResponse } from '../../../../lib/newui/api';
import { useApp } from '../../../../lib/newui/router';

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
      const msg = err instanceof Error ? err.message : 'Gagal memuat data admin.';
      if (msg.toLowerCase().includes('sesi') || msg.toLowerCase().includes('unauthorized')) {
        setAdminToken(null);
        navigate('/admin/login');
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, error, reload };
}

