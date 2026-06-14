import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { colors, textStyles, spacing } from '@/theme';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TextInput } from '@/components/ui/TextInput';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';

export default function ManageScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const qc = useQueryClient();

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

  const [name, setName] = useState(event?.name ?? '');
  const [maxGuests, setMaxGuests] = useState(event?.max_guests?.toString() ?? '');

  const { mutate: updateEvent, isPending: isUpdating } = useMutation({
    mutationFn: async () => {
      const newMax = maxGuests ? parseInt(maxGuests, 10) : null;
      if (newMax !== null && event && newMax < event.guest_count) {
        throw new Error(`Cannot set limit below current guest count (${event.guest_count})`);
      }

      const { error } = await supabase
        .from('events')
        .update({
          name: name.trim() || event?.name,
          max_guests: newMax,
          updated_at: new Date().toISOString(),
        })
        .eq('id', eventId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['event', eventId] });
      qc.invalidateQueries({ queryKey: ['events'] });
      Alert.alert('Saved', 'Event updated.');
    },
    onError: (err: Error) => Alert.alert('Error', err.message),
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
    onError: (err: Error) => Alert.alert('Error', err.message),
  });

  const confirmDelete = () => {
    Alert.alert(
      'Delete event',
      'This will permanently delete the event and all photos. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteEvent() },
      ]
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
              {event.guest_count} guests have already joined. Limit cannot be set below this.
            </Text>
          )}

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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.paper,
  },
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
  field: {
    marginBottom: spacing[4],
  },
  hint: {
    ...textStyles.caption,
    color: colors.muted,
    marginTop: -spacing[2],
    marginBottom: spacing[4],
    marginLeft: 2,
  },
  saveBtn: {
    marginBottom: spacing[3],
  },
  separator: {
    height: 1,
    backgroundColor: colors.hairline,
    marginVertical: spacing[4],
  },
});
