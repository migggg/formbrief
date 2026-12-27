import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from 'expo-camera';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { DEFAULT_ACCENT_COLOR } from '../constants/defaults';
import {
  importDirectDriveLink,
  parseDriveUrl,
} from '../services/driveService';

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [screenFocused, setScreenFocused] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [manualUrl, setManualUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanLocked, setScanLocked] = useState(false);
  const handledRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      handledRef.current = false;
      setScanLocked(false);
      return () => {
        setScreenFocused(false);
        setCameraOpen(false);
      };
    }, [])
  );

  const handleOpenCamera = async () => {
    if (!permission?.granted) {
      const next = await requestPermission();
      if (!next.granted) {
        Alert.alert(
          'Camera access needed',
          'Grant camera permission to scan QR codes, or paste a Google Drive link below.'
        );
        return;
      }
    }
    handledRef.current = false;
    setScanLocked(false);
    setCameraOpen(true);
  };

  const handleLink = async (rawValue: string) => {
    const parsed = parseDriveUrl(rawValue);
    if (!parsed) {
      Alert.alert(
        'Not a Google Drive link',
        'Scan or paste a public Google Drive folder, CSV/Excel file, or Google Sheets URL.',
        [
          {
            text: 'OK',
            onPress: () => {
              handledRef.current = false;
              setScanLocked(false);
            },
          },
        ]
      );
      return;
    }

    setCameraOpen(false);

    if (parsed.kind === 'folder') {
      router.push({
        pathname: '/drive',
        params: { folderId: parsed.id, sourceUrl: parsed.url },
      });
      return;
    }

    setBusy(true);
    try {
      const reportId = await importDirectDriveLink(parsed);
      router.replace({ pathname: '/review/[id]', params: { id: reportId } });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to import link.';
      Alert.alert('Import failed', message);
      handledRef.current = false;
      setScanLocked(false);
    } finally {
      setBusy(false);
    }
  };

  const onBarcodeScanned = (result: BarcodeScanningResult) => {
    if (handledRef.current || busy) return;
    handledRef.current = true;
    setScanLocked(true);
    void handleLink(result.data);
  };

  const showCamera = screenFocused && cameraOpen && Boolean(permission?.granted);

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.cameraBox}>
          {showCamera ? (
            <>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={scanLocked ? undefined : onBarcodeScanned}
              />
              <View style={styles.frameOverlay} pointerEvents="none">
                <View style={styles.scanFrame} />
              </View>
              <Pressable
                style={styles.closeCameraBtn}
                onPress={() => setCameraOpen(false)}
              >
                <Text style={styles.closeCameraText}>Close Camera</Text>
              </Pressable>
            </>
          ) : (
            <View style={styles.placeholderBox}>
              <Text style={styles.placeholderTitle}>QR Code Scanner</Text>
              <Text style={styles.placeholderText}>
                Open the camera to scan a Google Drive folder, file, or Google
                Sheets QR code.
              </Text>
              <Pressable
                style={styles.openCameraBtn}
                onPress={() => void handleOpenCamera()}
              >
                <Text style={styles.openCameraText}>Open QR Camera</Text>
              </Pressable>
            </View>
          )}

          {busy && (
            <View style={styles.busyOverlay}>
              <ActivityIndicator size="large" color="#FFFFFF" />
              <Text style={styles.busyText}>Downloading file...</Text>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Or paste a Drive / Sheets URL</Text>
          <TextInput
            value={manualUrl}
            onChangeText={setManualUrl}
            placeholder="https://drive.google.com/drive/folders/..."
            placeholderTextColor="#9CA3AF"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <Pressable
            disabled={busy || !manualUrl.trim()}
            style={[
              styles.openBtn,
              (busy || !manualUrl.trim()) && styles.btnDisabled,
            ]}
            onPress={() => void handleLink(manualUrl)}
          >
            <Text style={styles.openBtnText}>
              {busy ? 'Loading...' : 'Open Link'}
            </Text>
          </Pressable>
          <Text style={styles.hint}>
            {'Works with public folders, direct .csv/.xlsx links, and Google Sheets shared as "Anyone with the link — Viewer".'}
          </Text>
        </View>

        <Pressable
          style={styles.cachedLinkBtn}
          onPress={() => router.push('/drive')}
        >
          <Text style={styles.cachedLinkText}>Browse Saved Drive Folders</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  container: {
    padding: 16,
    paddingBottom: 40,
  },
  cameraBox: {
    height: 300,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#111827',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  frameOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanFrame: {
    width: 190,
    height: 190,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    opacity: 0.85,
  },
  closeCameraBtn: {
    position: 'absolute',
    bottom: 14,
    backgroundColor: 'rgba(17, 24, 39, 0.78)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  closeCameraText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  placeholderBox: {
    padding: 24,
    alignItems: 'center',
  },
  placeholderTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 6,
  },
  placeholderText: {
    color: '#D1D5DB',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 16,
  },
  openCameraBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 9,
  },
  openCameraText: {
    color: DEFAULT_ACCENT_COLOR,
    fontWeight: '700',
    fontSize: 14,
  },
  busyOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(17, 24, 39, 0.76)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  busyText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
    marginBottom: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
    color: '#111827',
    backgroundColor: '#FFFFFF',
    marginBottom: 10,
  },
  openBtn: {
    backgroundColor: DEFAULT_ACCENT_COLOR,
    paddingVertical: 11,
    borderRadius: 9,
    alignItems: 'center',
  },
  btnDisabled: {
    opacity: 0.5,
  },
  openBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  hint: {
    fontSize: 11,
    color: '#6B7280',
    lineHeight: 16,
    marginTop: 8,
  },
  cachedLinkBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  cachedLinkText: {
    color: DEFAULT_ACCENT_COLOR,
    fontSize: 13,
    fontWeight: '700',
  },
});