import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import DateTimePicker from '@react-native-community/datetimepicker';
import { colors, textStyles, spacing, radii } from '@/theme';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TextInput } from '@/components/ui/TextInput';
import { Toast } from '@/components/ui/Toast';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';

type PickerTarget = 'reveal-date' | 'reveal-time' | null;

function formatDateTime(d: Date) {
  return `${d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}

export default function ManageScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const qc = useQueryClient();
  const { toast, success: toastSuccess, error: toastError } = useToast();

  const { data: event } = useQuery({
    queryKey: ['event', eventId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .eq('id', eventId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const [name, setName] = useState('');
  const [maxGuests, setMaxGuests] = useState('');
  const [revealDate, setRevealDate] = useState<Date | null>(null);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [tempDate, setTempDate] = useState(new Date());

  useEffect(() => {
    if (event) {
      setName(event.name);
      setMaxGuests(event.max_guests?.toString() ?? '');
      setRevealDate(new Date(event.upload_close_at));
    }
  }, [event?.id]);

  const isAlreadyRevealed = event ? new Date() >= new Date(event.upload_close_at) : false;

  const openPicker = (target: PickerTarget) => {
    setTempDate(revealDate ?? new Date());
    setPickerTarget(target);
  };

  const commitPicker = () => {
    if (pickerTarget === 'reveal-date') {
      setRevealDate((prev) => {
        const merged = new Date(tempDate);
        merged.setHours(prev?.getHours() ?? 23, prev?.getMinutes() ?? 0);
        return merged;
      });
    }
    if (pickerTarget === 'reveal-time') {
      setRevealDate((prev) => {
        const merged = new Date(prev ?? new Date());
        merged.setHours(tempDate.getHours(), tempDate.getMinutes());
        return merged;
      });
    }
    setPickerTarget(null);
  };

  const { mutate: updateEvent, isPending: isUpdating } = useMutation({
    mutationFn: async () => {
      const newMax = maxGuests ? parseInt(maxGuests, 10) : null;
      if (newMax !== null && event && newMax < event.guest_count) {
        throw new Error(`Limit cannot be below current guest count (${event.guest_count})`);
      }
      if (revealDate && revealDate <= new Date() && !isAlreadyRevealed) {
        throw new Error('Reveal time must be in the future');
      }

      const { error } = await supabase
        .from('events')
        .update({
          name: name.trim() || event?.name,
          max_guests: newMax,
          updated_at: new Date().toISOString(),
          ...(revealDate && !isAlreadyRevealed
            ? { upload_close_at: revealDate.toISOString() }
            : {}),
        })
        .eq('id', eventId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['event', eventId] });
      qc.invalidateQueries({ queryKey: ['events'] });
      toastSuccess('Event updated');
    },
    onError: (err: Error) => toastError(err.message),
  });

  const { mutate: deleteEvent, isPending: isDeleting } = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('events').delete().eq('id', eventId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['events'] });
      router.replace('/(host)');
    },
    onError: (err: Error) => toastError(err.message),
  });

  const confirmDelete = () => {
    Alert.alert(
      'Delete event',
      'This permanently deletes the event and all photos. Cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteEvent() },
      ]
    );
  };

  const pickerMode = pickerTarget === 'reveal-time' ? 'time' : 'date';

  const renderPicker = () => {
    if (!pickerTarget) return null;

    const picker = (
      <DateTimePicker
        value={tempDate}
        mode={pickerMode}
        display={Platform.OS === 'android' ? 'default' : 'spinner'}
        minimumDate={new Date()}
        onValueChange={(_: any, date?: Date) => {
          if (!date) return;
          if (Platform.OS === 'android') {
            if (pickerTarget === 'reveal-date') {
              setRevealDate((prev) => {
                const merged = new Date(date);
                merged.setHours(prev?.getHours() ?? 23, prev?.getMinutes() ?? 0);
                return merged;
              });
            } else {
              setRevealDate((prev) => {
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

    if (Platform.OS === 'android') return picker;

    return (
      <Modal transparent animationType="slide">
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerSheet}>
            <View style={styles.pickerHeader}>
              <View style={styles.pickerModes}>
                <Pressable
                  onPress={() => openPicker('reveal-date')}
                  style={[styles.modeBtn, pickerTarget === 'reveal-date' && styles.modeBtnActive]}
                >
                  <Text style={[styles.modeBtnText, pickerTarget === 'reveal-date' && styles.modeBtnTextActive]}>Date</Text>
                </Pressable>
                <Pressable
                  onPress={() => openPicker('reveal-time')}
                  style={[styles.modeBtn, pickerTarget === 'reveal-time' && styles.modeBtnActive]}
                >
                  <Text style={[styles.modeBtnText, pickerTarget === 'reveal-time' && styles.modeBtnTextActive]}>Time</Text>
                </Pressable>
              </View>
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
          <Text style={styles.headerTitle}>Manage event</Text>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <TextInput
            label="Event name"
            value={name}
            onChangeText={setName}
            placeholder="Event name"
            style={styles.field}
          />

          <TextInput
            label="Max guests · optional"
            value={maxGuests}
            onChangeText={setMaxGuests}
            placeholder={event?.guest_count ? `Min ${event.guest_count}` : 'Unlimited'}
            keyboardType="number-pad"
            style={styles.field}
          />

          {event && (
            <Text style={styles.hint}>
              {event.guest_count} guests joined. Limit cannot go below this.
            </Text>
          )}

          <Text style={styles.fieldLabel}>Reveal time {isAlreadyRevealed && <Text style={styles.revealedTag}> · already revealed</Text>}</Text>
          {isAlreadyRevealed ? (
            <View style={styles.revealedRow}>
              <Ionicons name="lock-closed-outline" size={16} color={colors.muted} />
              <Text style={styles.revealedText}>{revealDate ? formatDateTime(revealDate) : '—'}</Text>
            </View>
          ) : (
            <View style={styles.closeDateRow}>
              <Pressable style={[styles.dateRow, styles.halfRow]} onPress={() => openPicker('reveal-date')}>
                <Ionicons name="calendar-outline" size={17} color={colors.muted} />
                <Text style={[styles.dateText, !revealDate && styles.datePlaceholder]}>
                  {revealDate
                    ? revealDate.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })
                    : 'Date'}
                </Text>
              </Pressable>
              <Pressable style={[styles.dateRow, styles.halfRow]} onPress={() => openPicker('reveal-time')}>
                <Ionicons name="time-outline" size={17} color={colors.muted} />
                <Text style={[styles.dateText, !revealDate && styles.datePlaceholder]}>
                  {revealDate
                    ? revealDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
                    : 'Time'}
                </Text>
              </Pressable>
            </View>
          )}

          <View style={styles.champagneHint}>
            <Text style={styles.champagneStar}>✦</Text>
            <Text style={styles.champagneText}>The album reveals at this moment.</Text>
          </View>

          <Button
            label="Save changes"
            onPress={() => updateEvent()}
            loading={isUpdating}
            style={styles.saveBtn}
          />

          <View style={styles.separator} />

          <Button
            label="Delete event"
            variant="secondary"
            onPress={confirmDelete}
            loading={isDeleting}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      {renderPicker()}
      <Toast message={toast.message} variant={toast.variant} />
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
    paddingTop: spacing[6],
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
  field: { marginBottom: spacing[4] },
  fieldLabel: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 10.5,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: '#9A98A2',
    marginBottom: spacing[2],
    marginLeft: 2,
  },
  revealedTag: {
    color: colors.positive,
    textTransform: 'none',
    letterSpacing: 0,
  },
  hint: {
    ...textStyles.caption,
    color: colors.muted,
    marginTop: -spacing[2],
    marginBottom: spacing[4],
    marginLeft: 2,
  },
  closeDateRow: {
    flexDirection: 'row',
    gap: spacing[3],
    marginBottom: spacing[2],
  },
  halfRow: { flex: 1 },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radii.input,
    paddingVertical: 14,
    paddingHorizontal: spacing[3],
  },
  dateText: {
    fontFamily: 'HankenGrotesk',
    fontSize: 14,
    color: colors.ink,
    flex: 1,
  },
  datePlaceholder: { color: colors.muted },
  revealedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: spacing[3],
    backgroundColor: colors.paper,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.hairline,
    marginBottom: spacing[2],
  },
  revealedText: { ...textStyles.body, color: colors.muted },
  champagneHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing[5],
    marginLeft: 2,
  },
  champagneStar: { color: colors.champagne, fontSize: 12 },
  champagneText: { ...textStyles.caption, color: colors.muted },
  saveBtn: { marginBottom: spacing[3] },
  separator: {
    height: 1,
    backgroundColor: colors.hairline,
    marginVertical: spacing[4],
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
