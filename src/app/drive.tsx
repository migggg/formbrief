import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { DEFAULT_ACCENT_COLOR } from '../constants/defaults';
import {
    listDriveSources,
    type DriveFileItem,
    type DriveSourceRecord,
} from '../db/repository';
import {
    importDriveFileItem,
    syncDriveFolder,
} from '../services/driveService';

export default function DriveScreen() {
  const params = useLocalSearchParams<{
    folderId?: string;
    sourceUrl?: string;
  }>();
  const initialFolderId = Array.isArray(params.folderId)
    ? params.folderId[0]
    : params.folderId;
  const initialSourceUrl = Array.isArray(params.sourceUrl)
    ? params.sourceUrl[0]
    : params.sourceUrl;

  const [savedSources, setSavedSources] = useState<DriveSourceRecord[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(
    initialFolderId ?? null
  );
  const [activeUrl, setActiveUrl] = useState<string | null>(
    initialSourceUrl ?? null
  );
  const [activeLabel, setActiveLabel] = useState<string>('Google Drive Folder');
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSavedSources = useCallback(() => {
    const list = listDriveSources();
    setSavedSources(list);
    return list;
  }, []);

  const refreshFolder = useCallback(
    async (folderId: string, sourceUrl: string) => {
      setSyncing(true);
      setErrorMsg(null);
      try {
        const result = await syncDriveFolder(folderId, sourceUrl);
        setActiveLabel(result.folderLabel);
        setFiles(result.files);
        loadSavedSources();
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unable to sync folder.';
        setErrorMsg(message);
        const cached = listDriveSources().find((s) => s.folderId === folderId);
        if (cached) {
          setActiveLabel(cached.folderLabel);
          setFiles(cached.cachedListing);
        }
      } finally {
        setSyncing(false);
      }
    },
    [loadSavedSources]
  );

  useEffect(() => {
    const cachedList = loadSavedSources();
    if (initialFolderId && initialSourceUrl) {
      const existing = cachedList.find((s) => s.folderId === initialFolderId);
      if (existing) {
        setActiveLabel(existing.folderLabel);
        setFiles(existing.cachedListing);
      }
      void refreshFolder(initialFolderId, initialSourceUrl);
    }
  }, [initialFolderId, initialSourceUrl, loadSavedSources, refreshFolder]);

  const handleSelectSaved = (source: DriveSourceRecord) => {
    setActiveFolderId(source.folderId);
    setActiveUrl(source.sourceUrl);
    setActiveLabel(source.folderLabel);
    setFiles(source.cachedListing);
    setErrorMsg(null);
  };

  const handleImportFile = async (item: DriveFileItem) => {
    setDownloadingId(item.id);
    try {
      const reportId = await importDriveFileItem(
        item,
        activeUrl ?? item.id
      );
      router.replace({ pathname: '/review/[id]', params: { id: reportId } });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Download failed.';
      Alert.alert('Import failed', message);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {activeFolderId && (
        <View style={styles.folderCard}>
          <View style={styles.folderTopRow}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.folderLabel}>{activeLabel}</Text>
              <Text style={styles.folderSub}>
                {files.length} spreadsheet {files.length === 1 ? 'file' : 'files'}
              </Text>
            </View>
            <Pressable
              disabled={syncing || !activeUrl}
              style={[styles.refreshBtn, syncing && styles.disabled]}
              onPress={() => {
                if (activeFolderId && activeUrl) {
                  void refreshFolder(activeFolderId, activeUrl);
                }
              }}
            >
              <Text style={styles.refreshBtnText}>
                {syncing ? 'Syncing...' : 'Refresh'}
              </Text>
            </Pressable>
          </View>

          {errorMsg && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {syncing && files.length === 0 ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator color={DEFAULT_ACCENT_COLOR} />
              <Text style={styles.loadingText}>Reading Drive folder...</Text>
            </View>
          ) : files.length === 0 ? (
            <Text style={styles.emptyText}>No cached files yet.</Text>
          ) : (
            files.map((item) => {
              const isBusy = downloadingId === item.id;
              const isSheet =
                item.mimeType === 'application/vnd.google-apps.spreadsheet';
              return (
                <Pressable
                  key={item.id}
                  disabled={downloadingId !== null}
                  onPress={() => void handleImportFile(item)}
                  style={styles.fileRow}
                >
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.fileName} numberOfLines={2}>
                      {item.name}
                    </Text>
                    <Text style={styles.fileType}>
                      {isSheet ? 'Google Sheet (downloads as CSV)' : 'Spreadsheet'}
                    </Text>
                  </View>
                  {isBusy ? (
                    <ActivityIndicator
                      size="small"
                      color={DEFAULT_ACCENT_COLOR}
                    />
                  ) : (
                    <Text style={styles.importTag}>Import</Text>
                  )}
                </Pressable>
              );
            })
          )}
        </View>
      )}

      <Text style={styles.sectionTitle}>
        Saved Folders ({savedSources.length})
      </Text>

      {savedSources.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>
            No synced folders yet. Scan a Drive folder QR code or paste a link
            to browse and cache its spreadsheets here.
          </Text>
          <Pressable
            style={styles.scanBtn}
            onPress={() => router.push('/scan')}
          >
            <Text style={styles.scanBtnText}>Open QR Scanner</Text>
          </Pressable>
        </View>
      ) : (
        savedSources.map((source) => {
          const selected = source.folderId === activeFolderId;
          return (
            <Pressable
              key={source.id}
              onPress={() => handleSelectSaved(source)}
              style={[styles.savedCard, selected && styles.savedCardActive]}
            >
              <Text style={styles.savedTitle}>{source.folderLabel}</Text>
              <Text style={styles.savedMeta}>
                {source.cachedListing.length} cached · Synced{' '}
                {new Date(source.lastSyncedAt).toLocaleString()}
              </Text>
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 40,
  },
  folderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
    marginBottom: 18,
  },
  folderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  folderLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  folderSub: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  refreshBtn: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  refreshBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: DEFAULT_ACCENT_COLOR,
  },
  disabled: {
    opacity: 0.5,
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
  },
  errorText: {
    fontSize: 12,
    color: '#991B1B',
    lineHeight: 17,
  },
  loadingWrap: {
    paddingVertical: 20,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    color: '#6B7280',
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  fileName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  fileType: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
  },
  importTag: {
    fontSize: 12,
    fontWeight: '700',
    color: DEFAULT_ACCENT_COLOR,
    backgroundColor: '#E5E7EB',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 16,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 19,
  },
  scanBtn: {
    marginTop: 12,
    backgroundColor: DEFAULT_ACCENT_COLOR,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 9,
  },
  scanBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  savedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 12,
    marginBottom: 8,
  },
  savedCardActive: {
    borderColor: DEFAULT_ACCENT_COLOR,
    borderWidth: 2,
  },
  savedTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  savedMeta: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 3,
  },
});