import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Paper,
  Tab,
  Tabs,
  TextField,
  Typography,
  Grid,
} from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { useAppDispatch, useAppSelector } from '@/hooks/redux';
import { fetchSettings, updateSettingsAction } from '@/store/settingsSlice';
import { hasPermission } from '@/store/authSlice';
import { BackupSettingsPage } from './BackupSettingsPage';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`settings-tabpanel-${index}`}
      aria-labelledby={`settings-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ pt: 3 }}>{children}</Box>}
    </div>
  );
}

export function SettingsPage() {
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((s) => s.auth);
  const { settings } = useAppSelector((s) => s.settings);
  
  const [tabValue, setTabValue] = useState(0);
  const [appName, setAppName] = useState(settings.appName);
  const [currencyCode, setCurrencyCode] = useState(settings.currencyCode);
  const [currencySymbol, setCurrencySymbol] = useState(settings.currencySymbol);
  
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  
  const canManage = hasPermission(user, 'stores.manage');

  useEffect(() => {
    dispatch(fetchSettings());
  }, [dispatch]);

  useEffect(() => {
    setAppName(settings.appName);
    setCurrencyCode(settings.currencyCode);
    setCurrencySymbol(settings.currencySymbol);
  }, [settings]);

  const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
    setMessage('');
    setError('');
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    
    setError('');
    setMessage('');
    
    try {
      await dispatch(updateSettingsAction({
        appName,
        currencyCode,
        currencySymbol,
      })).unwrap();
      setMessage('Settings updated successfully. Please reload pages to see changes.');
    } catch (err: any) {
      setError(err ?? 'Failed to update settings');
    }
  };

  return (
    <Box>
      <Typography variant="h5" gutterBottom>
        System Settings
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Manage system-wide configuration, including branding and database backups.
      </Typography>

      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs value={tabValue} onChange={handleTabChange} aria-label="settings tabs">
          <Tab label="General Settings" id="settings-tab-0" aria-controls="settings-tabpanel-0" />
          {canManage && (
            <Tab label="Database Backup & Restore" id="settings-tab-1" aria-controls="settings-tabpanel-1" />
          )}
        </Tabs>
      </Box>

      <TabPanel value={tabValue} index={0}>
        <Paper elevation={0} sx={{ p: 4, border: '1px solid', borderColor: 'divider', maxWidth: 600 }}>
          <Typography variant="h6" gutterBottom>
            Branding & Localization
          </Typography>
          
          {message && <Alert severity="success" sx={{ mb: 3 }}>{message}</Alert>}
          {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

          <Box component="form" onSubmit={handleSaveGeneral}>
            <Grid container spacing={3}>
              <Grid size={12}>
                <TextField
                  fullWidth
                  label="Application Name"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  disabled={!canManage}
                  required
                />
              </Grid>
              
              <Grid size={6}>
                <TextField
                  fullWidth
                  label="Currency Code"
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value)}
                  disabled={!canManage}
                  required
                  placeholder="e.g. USD, KES, EUR"
                />
              </Grid>
              
              <Grid size={6}>
                <TextField
                  fullWidth
                  label="Currency Symbol"
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  disabled={!canManage}
                  required
                  placeholder="e.g. $, KSh, €"
                />
              </Grid>

              {canManage && (
                <Grid size={12}>
                  <Button
                    type="submit"
                    variant="contained"
                    startIcon={<SaveIcon />}
                  >
                    Save Changes
                  </Button>
                </Grid>
              )}
            </Grid>
          </Box>
        </Paper>
      </TabPanel>

      {canManage && (
        <TabPanel value={tabValue} index={1}>
          <BackupSettingsPage />
        </TabPanel>
      )}
    </Box>
  );
}
