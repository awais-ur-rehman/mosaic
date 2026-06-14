import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, textStyles, spacing } from '@/theme';
import { IconButton } from '@/components/ui/IconButton';
import { Button } from '@/components/ui/Button';
import { Ionicons } from '@expo/vector-icons';

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);

  const handleBarcode = ({ data }: { data: string }) => {
    if (scanned) return;
    setScanned(true);

    // Extract join code from URL or use raw value
    let code = data;
    try {
      const url = new URL(data);
      const pathParts = url.pathname.split('/').filter(Boolean);
      code = pathParts[pathParts.length - 1] ?? data;
    } catch {
      // raw code, use as-is
    }

    router.replace({ pathname: '/(guest)/join', params: { code: code.toLowerCase() } });
  };

  if (!permission) return <View style={styles.container} />;

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.permContent}>
          <Ionicons name="camera-outline" size={48} color={colors.muted} />
          <Text style={styles.permTitle}>Camera access needed</Text>
          <Text style={styles.permBody}>
            Mosaic uses your camera to scan the event QR code.
          </Text>
          <Button label="Allow camera" onPress={requestPermission} style={styles.permBtn} />
          <Button
            label="Enter code manually"
            variant="secondary"
            onPress={() => router.replace('/(guest)/join')}
            style={styles.permBtn}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={scanned ? undefined : handleBarcode}
      />

      {/* Overlay */}
      <SafeAreaView style={styles.overlay}>
        <View style={styles.topBar}>
          <IconButton onPress={() => router.back()} variant="dark" size={42}>
            <Ionicons name="close" size={22} color="#fff" />
          </IconButton>
        </View>

        <View style={styles.center}>
          <View style={styles.frame}>
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />
          </View>
          <Text style={styles.hint}>Point at the event QR code</Text>
        </View>

        <View style={styles.bottom}>
          <Pressable
            style={styles.manualBtn}
            onPress={() => router.replace('/(guest)/join')}
          >
            <Text style={styles.manualText}>Enter code manually</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const FRAME = 240;
const CORNER = 24;
const THICKNESS = 3;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.stage },
  overlay: { flex: 1 },
  topBar: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[5],
  },
  frame: {
    width: FRAME,
    height: FRAME,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
    borderColor: '#fff',
  },
  cornerTL: { top: 0, left: 0, borderTopWidth: THICKNESS, borderLeftWidth: THICKNESS },
  cornerTR: { top: 0, right: 0, borderTopWidth: THICKNESS, borderRightWidth: THICKNESS },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: THICKNESS, borderLeftWidth: THICKNESS },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: THICKNESS, borderRightWidth: THICKNESS },
  hint: {
    ...textStyles.body,
    color: 'rgba(255,255,255,0.8)',
    fontWeight: '600',
  },
  bottom: {
    alignItems: 'center',
    paddingBottom: spacing[10],
  },
  manualBtn: {
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[6],
  },
  manualText: {
    ...textStyles.body,
    color: 'rgba(255,255,255,0.7)',
    fontWeight: '600',
  },
  permContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.gutter,
    gap: spacing[3],
  },
  permTitle: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '600',
    fontSize: 22,
    color: colors.ink,
    marginTop: spacing[3],
  },
  permBody: {
    ...textStyles.body,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 22,
  },
  permBtn: { width: '100%' },
});
