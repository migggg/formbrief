import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { DEFAULT_ACCENT_COLOR } from '../constants/defaults';
import { initDatabase } from '../db/schema';

export default function RootLayout() {
  useEffect(() => {
    initDatabase();
  }, []);

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: DEFAULT_ACCENT_COLOR },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontWeight: '700' },
        contentStyle: { backgroundColor: '#F3F4F6' },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'FormBrief' }} />
      <Stack.Screen
        name="scan"
        options={{ title: 'Scan QR or Paste Link' }}
      />
      <Stack.Screen
        name="drive"
        options={{ title: 'Google Drive Files' }}
      />
      <Stack.Screen
        name="presets"
        options={{ title: 'Branding Presets' }}
      />
      <Stack.Screen
        name="review/[id]"
        options={{ title: 'Review & Overrides' }}
      />
      <Stack.Screen name="report/[id]" options={{ title: 'Survey Report' }} />
    </Stack>
  );
}