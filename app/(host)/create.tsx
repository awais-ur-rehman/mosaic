import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Pressable,
  Modal,
  ActivityIndicator,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import { colors, textStyles, spacing, radii, shadow } from '@/theme';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TextInput } from '@/components/ui/TextInput';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/auth';
import { uploadCoverPhoto } from '@/lib/cloudinary-upload';
import { Ionicons } from '@expo/vector-icons';

function generateJoinCode(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

function formatDate(d: Date) {
  return d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}

function formatDateTime(d: Date) {
  return `${d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}

type PickerTarget = 'event-date' | 'close-date' | 'close-time' | null;

export default function CreateEventScreen() {
  const { user } = useAuthStore();
  const qc = useQueryClient();

  const [name, setName] = useState('');
  const [eventDate, setEventDate] = useState<Date | null>(null);
  const [closeDate, setCloseDate] = useState<Date | null>(null);
  const [maxGuests, setMaxGuests] = useState('');
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [coverPublicId, setCoverPublicId] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);

  // Temp value held while iOS spinner is open — committed on Done
  const [tempDate, setTempDate] = useState(new Date());

  const handlePickCover = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'] as any,
      allowsMultipleSelection: false,
      quality: 1,
    });

    if (result.canceled || !result.assets[0]) return;

    setUploadingCover(true);
    try {
      const cloudData = await uploadCoverPhoto(result.assets[0].uri);
      setCoverUri(result.assets[0].uri);
      setCoverPublicId(cloudData.public_id);
    } catch (err: any) {
      Alert.alert('Cover upload failed', err?.message ?? 'Try again');
    } finally {
      setUploadingCover(false);
    }
  };

  const openPicker = (target: PickerTarget) => {
    if (target === 'event-date') setTempDate(eventDate ?? new Date());
    if (target === 'close-date') setTempDate(closeDate ?? new Date());
    if (target === 'close-time') setTempDate(closeDate ?? new Date());
    setPickerTarget(target);
  };

  const commitPicker = () => {
    if (pickerTarget === 'event-date') setEventDate(tempDate);
    if (pickerTarget === 'close-date') {
      setCloseDate((prev) => {
        const base = prev ?? new Date();
        const merged = new Date(tempDate);
        merged.setHours(base.getHours(), base.getMinutes());
        return merged;
      });
    }
    if (pickerTarget === 'close-time') {
      setCloseDate((prev) => {
        const base = prev ?? new Date();
        const merged = new Date(base);
        merged.setHours(tempDate.getHours(), tempDate.getMinutes());
        return merged;
      });
    }
    setPickerTarget(null);
  };

  const pickerMode = pickerTarget === 'close-time' ? 'time' : 'date';
  const pickerValue = tempDate;

  const { mutate: createEvent, isPending } = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Sign in to create an event');
      if (!name.trim()) throw new Error('Event name required');
      if (!closeDate) throw new Error('Upload close date required');
      if (closeDate <= new Date()) throw new Error('Upload close time must be in the future');

      const joinCode = generateJoinCode();
      const { data, error } = await supabase
        .from('events')
        .insert({
          host_id: user.id,
          name: name.trim(),
          event_date: eventDate ? eventDate.toISOString().split('T')[0] : null,
          upload_close_at: closeDate.toISOString(),
          join_code: joinCode,
          max_guests: maxGuests ? parseInt(maxGuests, 10) : null,
          cover_public_id: coverPublicId ?? null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (event) => {
      qc.invalidateQueries({ queryKey: ['events', user?.id] });
      router.replace(`/(host)/events/${event.id}/dashboard`);
    },
    onError: (err: Error) => Alert.alert('Error', err.message),
  });

  // Android: DateTimePicker renders as a native dialog — no Modal needed
  // iOS: wrap in Modal with Done button
  const renderPicker = () => {
    if (!pickerTarget) return null;

    const picker = (
      <DateTimePicker
        value={pickerValue}
        mode={pickerMode}
        display={Platform.OS === 'android' ? 'default' : 'spinner'}
        minimumDate={new Date()}
        onValueChange={(_event: any, date?: Date) => {
          if (!date) return;
          if (Platform.OS === 'android') {
            // Android native dialog auto-closes — commit immediately
            if (pickerTarget === 'event-date') setEventDate(date);
            if (pickerTarget === 'close-date') {
              setCloseDate((prev) => {
                const merged = new Date(date);
                merged.setHours(prev?.getHours() ?? 23, prev?.getMinutes() ?? 0);
                return merged;
              });
            }
            if (pickerTarget === 'close-time') {
              setCloseDate((prev) => {
                const merged = new Date(prev ?? new Date());
                merged.setHours(date.getHours(), date.getMinutes());
                return merged;
              });
            }
            setPickerTarget(null);
          } else {
            setTempDate(date);
          }
        }}
        onDismiss={() => setPickerTarget(null)}
      />
    );

    if (Platform.OS === 'android') {
      return picker;
    }

    // iOS — modal sheet
    return (
      <Modal transparent animationType="slide">
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerSheet}>
            <View style={styles.pickerHeader}>
              {pickerTarget === 'close-date' || pickerTarget === 'close-time' ? (
                <View style={styles.pickerModes}>
                  <Pressable
                    onPress={() => openPicker('close-date')}
                    style={[styles.modeBtn, pickerTarget === 'close-date' && styles.modeBtnActive]}
                  >
                    <Text style={[styles.modeBtnText, pickerTarget === 'close-date' && styles.modeBtnTextActive]}>Date</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => openPicker('close-time')}
                    style={[styles.modeBtn, pickerTarget === 'close-time' && styles.modeBtnActive]}
                  >
                    <Text style={[styles.modeBtnText, pickerTarget === 'close-time' && styles.modeBtnTextActive]}>Time</Text>
                  </Pressable>
                </View>
              ) : <View />}
              <Pressable onPress={commitPicker}>
                <Text style={styles.pickerDone}>Done</Text>
              </Pressable>
            </View>
            {picker}
          </View>
        </View>
      </Modal>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.header}>
          <IconButton onPress={() => router.back()} size={40}>
            <Ionicons name="chevron-back" size={20} color={colors.ink} />
          </IconButton>
          <Text style={styles.headerTitle}>New event</Text>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.fieldLabel}>Event name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Sara & Daniel"
            autoFocus
            style={styles.field}
          />

          <Text style={styles.fieldLabel}>Event date</Text>
          <Pressable style={styles.dateRow} onPress={() => openPicker('event-date')}>
            <Ionicons name="calendar-outline" size={19} color={colors.muted} />
            <Text style={[styles.dateText, !eventDate && styles.datePlaceholder]}>
              {eventDate ? formatDate(eventDate) : 'Select date'}
            </Text>
          </Pressable>

          <Text style={styles.fieldLabel}>Upload closes</Text>
          <View style={styles.closeDateRow}>
            <Pressable style={[styles.dateRow, styles.halfRow]} onPress={() => openPicker('close-date')}>
              <Ionicons name="calendar-outline" size={19} color={colors.muted} />
              <Text style={[styles.dateText, !closeDate && styles.datePlaceholder]}>
                {closeDate
                  ? closeDate.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })
                  : 'Date'}
              </Text>
            </Pressable>
            <Pressable style={[styles.dateRow, styles.halfRow]} onPress={() => openPicker('close-time')}>
              <Ionicons name="time-outline" size={19} color={colors.muted} />
              <Text style={[styles.dateText, !closeDate && styles.datePlaceholder]}>
                {closeDate
                  ? closeDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
                  : 'Time'}
              </Text>
            </Pressable>
          </View>
          <View style={styles.champagneHint}>
            <Text style={styles.champagneStar}>✦</Text>
            <Text style={styles.champagneText}>The album reveals at this moment.</Text>
          </View>

          <Text style={styles.fieldLabel}>Cover photo <Text style={styles.optional}>· optional</Text></Text>
          <Pressable style={styles.coverPlaceholder} onPress={handlePickCover} disabled={uploadingCover}>
            {uploadingCover ? (
              <ActivityIndicator color={colors.iris} />
            ) : coverUri ? (
              <>
                <Image source={{ uri: coverUri }} style={styles.coverPreview} />
                <View style={styles.coverChange}>
                  <Text style={styles.coverChangeText}>Change</Text>
                </View>
              </>
            ) : (
              <>
                <Ionicons name="image-outline" size={24} color={colors.muted} />
                <Text style={styles.coverText}>Add cover photo</Text>
              </>
            )}
          </Pressable>

          <Text style={styles.fieldLabel}>Max guests <Text style={styles.optional}>· optional</Text></Text>
          <TextInput
            value={maxGuests}
            onChangeText={setMaxGuests}
            placeholder="100"
            keyboardType="number-pad"
            style={styles.field}
          />
        </ScrollView>

        <View style={styles.footer}>
          <Button label="Create event" onPress={() => createEvent()} loading={isPending} />
        </View>
      </KeyboardAvoidingView>

      {renderPicker()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    paddingBottom: spacing[3],
  },
  headerTitle: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '600',
    fontSize: 18,
    color: colors.ink,
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing[6],
  },
  fieldLabel: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 10.5,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: '#9A98A2',
    marginTop: spacing[5],
    marginBottom: spacing[2],
    marginLeft: 2,
  },
  optional: {
    fontFamily: 'HankenGrotesk',
    fontWeight: '500',
    color: '#C7C5CE',
    letterSpacing: 0,
    textTransform: 'none',
  },
  field: {},
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radii.input,
    paddingVertical: 15,
    paddingHorizontal: spacing[4],
  },
  closeDateRow: {
    flexDirection: 'row',
    gap: spacing[3],
  },
  halfRow: { flex: 1 },
  dateText: {
    fontFamily: 'HankenGrotesk',
    fontSize: 15,
    color: colors.ink,
    flex: 1,
  },
  datePlaceholder: { color: colors.muted },
  champagneHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing[2],
    marginLeft: 2,
  },
  champagneStar: { color: colors.champagne, fontSize: 12 },
  champagneText: { ...textStyles.caption, color: colors.muted },
  coverPlaceholder: {
    height: 120,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  coverText: { ...textStyles.body, color: colors.muted },
  coverPreview: { width: '100%', height: '100%', borderRadius: radii.card } as any,
  coverChange: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
  },
  coverChangeText: { fontFamily: 'HankenGrotesk-SemiBold', fontSize: 13, color: colors.ink },
  footer: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing[8],
    paddingTop: spacing[3],
  },
  pickerOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  pickerSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingBottom: spacing[6],
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  pickerModes: { flexDirection: 'row', gap: spacing[2] },
  modeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: colors.paper,
  },
  modeBtnActive: { backgroundColor: colors.irisTint },
  modeBtnText: { fontFamily: 'HankenGrotesk-SemiBold', fontSize: 14, color: colors.muted },
  modeBtnTextActive: { color: colors.iris },
  pickerDone: { fontFamily: 'HankenGrotesk-SemiBold', fontSize: 16, color: colors.iris },
});
