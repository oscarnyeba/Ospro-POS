import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import { apiRequest, ApiError } from '@/api/client';
import type { User } from '@/types';

const TOKEN_KEY = 'retail_erp_token';

type AuthState = {
  user: User | null;
  token: string | null;
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
};

const storedToken = localStorage.getItem(TOKEN_KEY);

const initialState: AuthState = {
  user: null,
  token: storedToken,
  status: 'idle',
  error: null,
};

export const login = createAsyncThunk(
  'auth/login',
  async (payload: { identifier: string; password: string }, { rejectWithValue }) => {
    try {
      const data = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      localStorage.setItem(TOKEN_KEY, data.token);
      return data;
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Login failed';
      return rejectWithValue(message);
    }
  }
);

export const fetchMe = createAsyncThunk('auth/fetchMe', async (_, { getState, rejectWithValue }) => {
  const token = (getState() as { auth: AuthState }).auth.token;
  if (!token) return rejectWithValue('No token');

  try {
    const data = await apiRequest<{ user: User }>('/api/auth/me', { token });
    return data.user;
  } catch {
    localStorage.removeItem(TOKEN_KEY);
    return rejectWithValue('Session expired');
  }
});

export const changePassword = createAsyncThunk(
  'auth/changePassword',
  async (
    payload: { currentPassword: string; newPassword: string },
    { getState, rejectWithValue }
  ) => {
    const token = (getState() as { auth: AuthState }).auth.token;
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        token,
        body: JSON.stringify(payload),
      });
    } catch (err) {
      return rejectWithValue(err instanceof Error ? err.message : 'Failed to change password');
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    logout(state) {
      state.user = null;
      state.token = null;
      state.status = 'idle';
      state.error = null;
      localStorage.removeItem(TOKEN_KEY);
    },
    clearError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(login.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.token = action.payload.token;
        state.user = action.payload.user;
      })
      .addCase(login.rejected, (state, action) => {
        state.status = 'failed';
        state.error = (action.payload as string) ?? 'Login failed';
      })
      .addCase(fetchMe.fulfilled, (state, action: PayloadAction<User>) => {
        state.user = action.payload;
        state.status = 'succeeded';
      })
      .addCase(fetchMe.rejected, (state) => {
        state.user = null;
        state.token = null;
        state.status = 'failed';
      });
  },
});

export const { logout, clearError } = authSlice.actions;
export default authSlice.reducer;

export function hasPermission(user: User | null, code: string): boolean {
  if (!user) return false;
  if (user.role.name === 'System Administrator') return true;
  return user.permissions.includes(code);
}
