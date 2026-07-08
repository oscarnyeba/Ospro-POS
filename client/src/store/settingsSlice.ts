import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import { apiRequest } from '@/api/client';

export type SystemSettings = {
  appName: string;
  currencyCode: string;
  currencySymbol: string;
};

type SettingsState = {
  settings: SystemSettings;
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
};

const initialState: SettingsState = {
  settings: {
    appName: 'OSPRO SOLUTIONS',
    currencyCode: 'USD',
    currencySymbol: '$',
  },
  status: 'idle',
  error: null,
};

export const fetchSettings = createAsyncThunk(
  'settings/fetchSettings',
  async (_, { getState, rejectWithValue }) => {
    const token = (getState() as any).auth.token;
    try {
      const data = await apiRequest<{ settings: SystemSettings }>('/api/system/settings', { token });
      return data.settings;
    } catch (err: any) {
      return rejectWithValue(err.message ?? 'Failed to fetch settings');
    }
  }
);

export const updateSettingsAction = createAsyncThunk(
  'settings/updateSettings',
  async (payload: Partial<SystemSettings>, { getState, rejectWithValue }) => {
    const token = (getState() as any).auth.token;
    try {
      const data = await apiRequest<{ settings: SystemSettings }>('/api/system/settings', {
        method: 'PATCH',
        token,
        body: JSON.stringify(payload),
      });
      return data.settings;
    } catch (err: any) {
      return rejectWithValue(err.message ?? 'Failed to update settings');
    }
  }
);

const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchSettings.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(fetchSettings.fulfilled, (state, action: PayloadAction<SystemSettings>) => {
        state.status = 'succeeded';
        state.settings = action.payload;
      })
      .addCase(fetchSettings.rejected, (state, action) => {
        state.status = 'failed';
        state.error = (action.payload as string) ?? 'Failed to fetch settings';
      })
      .addCase(updateSettingsAction.fulfilled, (state, action: PayloadAction<SystemSettings>) => {
        state.settings = action.payload;
      });
  },
});

export default settingsSlice.reducer;
