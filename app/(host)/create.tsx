import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { colors, textStyles, spacing, radii } from '@/theme';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TextInput } from '@/components/ui/TextInput';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/auth';
import { Ionicons } from '@expo/vector-icons';

function generateJoinCode(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

export default function CreateEventScreen() {
  const { user } = useAuthStore();
  const qc = useQueryClient();

  const [name, setName] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [uploadCloseDate, setUploadCloseDate] = useState('');
  const [uploadCloseTime, setUploadCloseTime] = useState('23:00');
  const [maxGuests, setMaxGuests] = useState('');

  const { mutate: createEvent, isPending } = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Not signed in');
      if (!name.trim()) throw new Error('Event name required');
      if (!uploadCloseDate) throw new Error('Upload close date required');

      const uploadCloseAt = new Date(`${uploadCloseDate}T${uploadCloseTime}:00`);
      if (uploadCloseAt <= new Date()) throw new Error('Upload close time must be in the future');

      const joinCode = generateJoinCode();

      const { data, error } = await supabase
        .from('events')
        .insert({
          host_id: user.id,
          name: name.trim(),
          event_date: eventDate || null,
          upload_close_at: uploadCloseAt.toISOString(),
          join_code: joinCode,
          max_guests: maxGuests ? parseInt(maxGuests, 10) : null,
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
    onError: (err: Error) => {
      Alert.alert('Error', err.message);
    },
  });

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
          <TextInput
            label="Event name"
            value={name}
            onChangeText={setName}
            placeholder="e.g. Sara & Daniel"
            autoFocus
            style={styles.field}
          />

          <TextInput
            label="Event date"
            value={eventDate}
            onChangeText={setEventDate}
            placeholder="YYYY-MM-DD"
            keyboardType="numbers-and-punctuation"
            style={styles.field}
          />

          <TextInput
            label="Upload closes"
            value={uploadCloseDate}
            onChangeText={setUploadCloseDate}
            placeholder="YYYY-MM-DD"
            keyboardType="numbers-and-punctuation"
            style={styles.field}
          />

          <TextInput
            label="Close time (24h)"
            value={uploadCloseTime}
            onChangeText={setUploadCloseTime}
            placeholder="23:00"
            keyboardType="numbers-and-punctuation"
            style={styles.field}
          />

          <View style={styles.hint}>
            <Text style={styles.hintText}>✦ The album reveals at this moment.</Text>
          </View>

          <TextInput
            label="Max guests · optional"
            value={maxGuests}
            onChangeText={setMaxGuests}
            placeholder="e.g. 100"
            keyboardType="number-pad"
            style={styles.field}
          />
        </ScrollView>

        <View style={styles.footer}>
          <Button label="Create event" onPress={() => createEvent()} loading={isPending} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  flex: {
    flex: 1,
  },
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
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing[6],
  },
  field: {
    marginBottom: spacing[4],
  },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing[4],
    marginTop: -spacing[2],
  },
  hintText: {
    ...textStyles.caption,
    color: colors.champagneDark,
  },
  footer: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing[8],
    paddingTop: spacing[3],
  },
});
