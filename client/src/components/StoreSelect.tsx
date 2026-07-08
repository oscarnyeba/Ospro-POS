import { FormControl, InputLabel, MenuItem, Select, type SelectChangeEvent } from '@mui/material';
import { useEffect, useState } from 'react';
import { apiRequest } from '@/api/client';
import { useAppSelector } from '@/hooks/redux';
import type { Store } from '@/types';

type Props = {
  value: string;
  onChange: (storeId: string) => void;
  label?: string;
  fullWidth?: boolean;
  size?: 'small' | 'medium';
};

export function StoreSelect({ value, onChange, label = 'Store', fullWidth = true, size = 'small' }: Props) {
  const { token, user } = useAppSelector((s) => s.auth);
  const [stores, setStores] = useState<Store[]>([]);

  useEffect(() => {
    if (!token) return;
    apiRequest<{ stores: Store[] }>('/api/stores', { token })
      .then((r) => {
        setStores(r.stores.filter((s) => s.status === 'ACTIVE'));
        if (!value && r.stores.length > 0) {
          const defaultStore = user?.stores[0]?.id ?? r.stores[0]?.id;
          if (defaultStore) onChange(defaultStore);
        }
      })
      .catch(console.error);
  }, [token]);

  const handleChange = (e: SelectChangeEvent) => onChange(e.target.value);

  return (
    <FormControl fullWidth={fullWidth} size={size}>
      <InputLabel>{label}</InputLabel>
      <Select value={value} label={label} onChange={handleChange}>
        {stores.map((s) => (
          <MenuItem key={s.id} value={s.id}>
            {s.name} ({s.code})
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}
