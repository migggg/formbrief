import { File } from 'expo-file-system';
import { useEffect, useState } from 'react';
import {
    Alert,
    Image,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    View,
} from 'react-native';
import {
    ACCENT_SWATCHES,
    DEFAULT_ACCENT_COLOR,
    PAPER_SIZES,
    type PaperSizeKey,
} from '../constants/defaults';
import {
    deletePreset,
    listPresets,
    savePreset,
    type PresetRecord,
} from '../db/repository';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function detectImageMime(base64: string): string | null {
  const head = base64.slice(0, 12);
  if (head.startsWith('iVBOR')) return 'image/png';
  if (head.startsWith('/9j/')) return 'image/jpeg';
  if (head.startsWith('R0lG')) return 'image/gif';
  if (head.startsWith('UklGR')) return 'image/webp';
  return null;
}

export default function PresetsScreen() {
  const [presets, setPresets] = useState<PresetRecord[]>([]);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [orgTitle, setOrgTitle] = useState('');
  const [footerText, setFooterText] = useState('');
  const [accentColor, setAccentColor] = useState(DEFAULT_ACCENT_COLOR);
  const [paperSize, setPaperSize] = useState<PaperSizeKey>('letter');
  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [isDefault, setIsDefault] = useState(false);

  const loadIntoForm = (preset: PresetRecord) => {
    setEditingId(preset.id);
    setName(preset.name);
    setOrgTitle(preset.orgTitle);
    setFooterText(preset.footerText);
    setAccentColor(preset.accentColor);
    setPaperSize(preset.paperSize);
    setLogoUri(preset.logoUri);
    setIsDefault(preset.isDefault);
  };

  const resetForNew = () => {
    setEditingId(undefined);
    setName('');
    setOrgTitle('');
    setFooterText('Generated offline on mobile');
    setAccentColor(DEFAULT_ACCENT_COLOR);
    setPaperSize('letter');
    setLogoUri(null);
    setIsDefault(false);
  };

  const refresh = (selectId?: string) => {
    const list = listPresets();
    setPresets(list);
    if (selectId) {
      const target = list.find((p) => p.id === selectId);
      if (target) {
        loadIntoForm(target);
        return;
      }
    }
    const fallback = list.find((p) => p.isDefault) ?? list[0];
    if (fallback) {
      loadIntoForm(fallback);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const previewColor = HEX_COLOR_RE.test(accentColor.trim())
    ? accentColor.trim()
    : DEFAULT_ACCENT_COLOR;

  const handlePickLogo = async () => {
    try {
      const picked = await File.pickFileAsync(undefined, 'image/*');
      const file = Array.isArray(picked) ? picked[0] : picked;
      if (!file) return;

      const base64 = await file.base64();
      const mime = detectImageMime(base64);
      if (!mime) {
        Alert.alert(
          'Unsupported image',
          'Please pick a PNG, JPEG, GIF, or WebP logo image.'
        );
        return;
      }

      if (base64.length > 1_400_000) {
        Alert.alert(
          'Image too large',
          'Please pick a smaller logo image (under ~1 MB) so offline PDF export stays fast.'
        );
        return;
      }

      setLogoUri(`data:${mime};base64,${base64}`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (/cancel/i.test(msg)) return;
      Alert.alert('Logo upload failed', msg);
    }
  };

  const handleSave = () => {
    const cleanName = name.trim();
    const cleanOrg = orgTitle.trim();
    const cleanColor = accentColor.trim();

    if (!cleanName) {
      Alert.alert('Missing name', 'Enter a preset name (e.g., Campus Event).');
      return;
    }
    if (!HEX_COLOR_RE.test(cleanColor)) {
      Alert.alert(
        'Invalid hex color',
        'Pick a swatch or enter a 6-digit hex color like #800000.'
      );
      return;
    }

    const saved = savePreset({
      id: editingId,
      name: cleanName,
      orgTitle: cleanOrg || cleanName,
      footerText: footerText.trim(),
      accentColor: cleanColor,
      paperSize,
      logoUri,
      isDefault,
    });

    refresh(saved.id);
    Alert.alert('Saved', `"${saved.name}" is ready for reports and PDF export.`);
  };

  const handleDelete = () => {
    if (!editingId) return;
    if (presets.length <= 1) {
      Alert.alert('Cannot delete', 'Keep at least one branding preset.');
      return;
    }

    Alert.alert(
      'Delete preset?',
      `Remove "${name}"? Existing reports using it will fall back to default styling.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deletePreset(editingId);
            refresh();
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerRow}>
          <Text style={styles.sectionTitle}>
            Saved Presets ({presets.length})
          </Text>
          <Pressable style={styles.newBtn} onPress={resetForNew}>
            <Text style={styles.newBtnText}>+ New Preset</Text>
          </Pressable>
        </View>

        {presets.map((preset) => {
          const active = preset.id === editingId;
          const paperLabel =
            PAPER_SIZES.find((p) => p.key === preset.paperSize)?.label ??
            preset.paperSize;
          return (
            <Pressable
              key={preset.id}
              onPress={() => loadIntoForm(preset)}
              style={[
                styles.presetCard,
                active && { borderColor: preset.accentColor, borderWidth: 2 },
              ]}
            >
              <View
                style={[styles.colorBar, { backgroundColor: preset.accentColor }]}
              />
              {preset.logoUri ? (
                <Image
                  source={{ uri: preset.logoUri }}
                  style={styles.cardLogo}
                  resizeMode="contain"
                />
              ) : null}
              <View style={{ flex: 1 }}>
                <View style={styles.cardTitleRow}>
                  <Text style={styles.presetName}>{preset.name}</Text>
                  {preset.isDefault && (
                    <Text style={styles.defaultBadge}>DEFAULT</Text>
                  )}
                </View>
                <Text style={styles.presetMeta} numberOfLines={1}>
                  {preset.orgTitle} · {paperLabel}
                </Text>
              </View>
            </Pressable>
          );
        })}

        <View style={styles.editorCard}>
          <Text style={styles.editorTitle}>
            {editingId ? 'Edit Preset' : 'Create New Preset'}
          </Text>

          <View style={[styles.previewBanner, { backgroundColor: previewColor }]}>
            {logoUri ? (
              <Image
                source={{ uri: logoUri }}
                style={styles.previewLogo}
                resizeMode="contain"
              />
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={styles.previewOrg} numberOfLines={1}>
                {orgTitle.trim() || 'Organization Header'}
              </Text>
              <Text style={styles.previewSub} numberOfLines={1}>
                {name.trim() || 'Preset Name'}
              </Text>
            </View>
          </View>

          <Text style={styles.label}>Preset Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g., Campus Event (Folio)"
            style={styles.input}
          />

          <Text style={styles.label}>Organization / PDF Header Title</Text>
          <TextInput
            value={orgTitle}
            onChangeText={setOrgTitle}
            placeholder="e.g., PUP Taguig Campus"
            style={styles.input}
          />

          <Text style={styles.label}>PDF Footer Text</Text>
          <TextInput
            value={footerText}
            onChangeText={setFooterText}
            placeholder="Shown at the bottom of exported PDFs"
            style={styles.input}
          />

          <Text style={styles.label}>Accent Color</Text>
          <View style={styles.swatchRow}>
            {ACCENT_SWATCHES.map((hex) => {
              const selected =
                accentColor.trim().toLowerCase() === hex.toLowerCase();
              return (
                <Pressable
                  key={hex}
                  onPress={() => setAccentColor(hex)}
                  style={[
                    styles.swatch,
                    { backgroundColor: hex },
                    selected && styles.swatchSelected,
                  ]}
                />
              );
            })}
            <TextInput
              value={accentColor}
              onChangeText={setAccentColor}
              placeholder="#1E3A5F"
              autoCapitalize="characters"
              maxLength={7}
              style={styles.hexInput}
            />
          </View>

          <Text style={styles.label}>Paper Size</Text>
          <View style={styles.paperGrid}>
            {PAPER_SIZES.map((option) => {
              const active = paperSize === option.key;
              return (
                <Pressable
                  key={option.key}
                  onPress={() => setPaperSize(option.key)}
                  style={[
                    styles.paperChip,
                    active && {
                      backgroundColor: previewColor,
                      borderColor: previewColor,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.paperChipText,
                      active && styles.paperChipTextActive,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Logo (optional, embedded in PDF)</Text>
          <View style={styles.logoRow}>
            <Pressable
              style={styles.logoBtn}
              onPress={() => void handlePickLogo()}
            >
              <Text style={styles.logoBtnText}>
                {logoUri ? 'Change Logo' : 'Pick Logo Image'}
              </Text>
            </Pressable>
            {logoUri && (
              <Pressable
                style={styles.removeLogoBtn}
                onPress={() => setLogoUri(null)}
              >
                <Text style={styles.removeLogoText}>Remove</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.switchTitle}>Default for new reports</Text>
              <Text style={styles.switchSub}>
                Automatically applied when importing local CSV/Excel or Drive
                files.
              </Text>
            </View>
            <Switch
              value={isDefault}
              onValueChange={setIsDefault}
              trackColor={{ true: previewColor, false: '#D1D5DB' }}
            />
          </View>

          <Pressable
            style={[styles.saveBtn, { backgroundColor: previewColor }]}
            onPress={handleSave}
          >
            <Text style={styles.saveBtnText}>
              {editingId ? 'Save Changes' : 'Create Preset'}
            </Text>
          </Pressable>

          {editingId && presets.length > 1 && (
            <Pressable style={styles.deleteBtn} onPress={handleDelete}>
              <Text style={styles.deleteBtnText}>Delete Preset</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 48,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  newBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: DEFAULT_ACCENT_COLOR,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  newBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: DEFAULT_ACCENT_COLOR,
  },
  presetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 12,
    marginBottom: 8,
    gap: 10,
  },
  colorBar: {
    width: 6,
    height: 36,
    borderRadius: 3,
  },
  cardLogo: {
    width: 32,
    height: 32,
    borderRadius: 4,
    backgroundColor: '#F3F4F6',
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  presetName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  defaultBadge: {
    fontSize: 9,
    fontWeight: '700',
    color: '#0F766E',
    backgroundColor: '#CCFBF1',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  presetMeta: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  editorCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
    marginTop: 12,
  },
  editorTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 10,
  },
  previewBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    padding: 12,
    gap: 10,
    marginBottom: 12,
  },
  previewLogo: {
    width: 38,
    height: 38,
    borderRadius: 5,
    backgroundColor: '#FFFFFF',
  },
  previewOrg: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: '#F3F4F6',
  },
  previewSub: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 1,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 5,
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#FFFFFF',
  },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchSelected: {
    borderColor: '#111827',
  },
  hexInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    width: 90,
    fontSize: 13,
    color: '#111827',
  },
  paperGrid: {
    gap: 6,
  },
  paperChip: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#F9FAFB',
  },
  paperChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  paperChipTextActive: {
    color: '#FFFFFF',
  },
  logoRow: {
    flexDirection: 'row',
    gap: 8,
  },
  logoBtn: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  logoBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  removeLogoBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignItems: 'center',
  },
  removeLogoText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#B91C1C',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  switchSub: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  saveBtn: {
    marginTop: 16,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  deleteBtn: {
    marginTop: 8,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  deleteBtnText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '700',
  },
});