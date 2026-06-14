import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { colors, textStyles, spacing, radii, shadow } from '@/theme';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TextInput } from '@/components/ui/TextInput';
import { StackedCover } from '@/components/StackedCover';
import { supabase } from '@/lib/supabase';
import { getDeviceToken } from '@/lib/device-token';
import * as SecureStore from 'expo-secure-store';
import { Ionicons } from '@expo/vector-icons';

const DEMO_URLS: [string, string, string] = [
  'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?w=420&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?w=420&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1519225421980-715cb0215aed?w=420&q=70&auto=format&fit=crop',
];

export default function JoinScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [displayName, setDisplayName] = useState('');
  const [joinCode, setJoinCode] = useState(code ?? '');

  const { data: eventInfo, isLoading: isLoadingEvent } = useQuery({
    queryKey: ['event-by-code', joinCode],
    queryFn: async () => {
      if (!joinCode) return null;
      const { data, error } = await supabase.rpc('get_event_by_code', {
        p_join_code: joinCode.toLowerCase(),
      });
      if (error) throw error;
      return data?.[0] ?? null;
    },
    enabled: joinCode.length >= 6,
  });

  const { mutate: joinEvent, isPending } = useMutation({
    mutationFn: async () => {
      if (!displayName.trim()) throw new Error('Enter your name to join');
      if (!eventInfo) throw new Error('Event not found');

      const deviceToken = await getDeviceToken();

      const { data, error } = await supabase.rpc('join_event', {
        p_join_code: joinCode.toLowerCase(),
        p_display_name: displayName.trim(),
        p_device_token: deviceToken,
      });

      if (error) {
        if (error.message.includes('EVENT_FULL')) throw new Error('EVENT_FULL');
        if (error.message.includes('EVENT_ENDED')) throw new Error('EVENT_ENDED');
        throw error;
      }

      await SecureStore.setItemAsync(`guest_id_${eventInfo.id}`, (data as any).id);
      return { guest: data, eventId: eventInfo.id };
    },
    onSuccess: ({ eventId }) => {
      router.replace(`/(guest)/events/${eventId}/upload`);
    },
    onError: (err: Error) => {
      if (err.message === 'EVENT_FULL') {
        Alert.alert('Event is full', 'The guest limit has been reached. Ask the couple to raise it.');
      } else if (err.message === 'EVENT_ENDED') {
        Alert.alert('Event ended', 'Uploads are closed.');
      } else {
        Alert.alert('Error', err.message);
      }
    },
  });

  const isActive = eventInfo && !eventInfo.is_full && !eventInfo.has_ended;
  const isFull = eventInfo?.is_full;
  const hasEnded = eventInfo?.has_ended;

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
        </View>

        <View style={styles.content}>
          <StackedCover urls={DEMO_URLS} size={210} style={styles.cover} />

          {eventInfo ? (
            <>
              <Text style={styles.eventName}>{eventInfo.name}</Text>
              <Text style={styles.eventSub}>
                {new Date(eventInfo.upload_close_at).toLocaleDateString('en-US', {
                  weekday: 'short', day: 'numeric', month: 'short',
                })} · you're invited to add photos
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.eventName}>Join an event</Text>
              <Text style={styles.eventSub}>Enter the 6-character code</Text>
            </>
          )}

          {!code && (
            <TextInput
              label="Event code"
              value={joinCode}
              onChangeText={setJoinCode}
              placeholder="e.g. sd24ab"
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.field}
            />
          )}

          {isActive && (
            <View style={styles.joinSection}>
              <TextInput
                label="Your name"
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="e.g. Priya"
                autoFocus={!!code}
                style={styles.field}
              />
              <Button label="Join event" onPress={() => joinEvent()} loading={isPending} />
              <Text style={styles.noAccount}>No account needed · just a name.</Text>
            </View>
          )}

          {isFull && (
            <View style={styles.stateCard}>
              <Text style={styles.stateTitle}>This event is full.</Text>
              <Text style={styles.stateBody}>
                The guest limit has been reached. Ask the couple to raise it to let more people in.
              </Text>
            </View>
          )}

          {hasEnded && !isFull && (
            <View style={styles.endedSection}>
              <View style={styles.stateCard}>
                <Text style={styles.stateTitle}>This event has ended.</Text>
                <Text style={styles.stateBody}>Uploads are closed — but the album is open.</Text>
              </View>
              <Button
                label="View album"
                variant="dark"
                onPress={() => router.push(`/(guest)/events/${eventInfo.id}/album`)}
                style={styles.viewAlbumBtn}
              />
            </View>
          )}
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
  flex: { flex: 1 },
  header: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[6],
    paddingBottom: spacing[2],
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingBottom: spacing[8],
  },
  cover: {
    marginBottom: spacing[2],
  },
  eventName: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 30,
    color: colors.ink,
    letterSpacing: -1,
    marginTop: spacing[2],
    textAlign: 'center',
  },
  eventSub: {
    ...textStyles.body,
    color: colors.muted,
    marginTop: spacing[2],
    textAlign: 'center',
  },
  field: {
    marginTop: spacing[6],
    width: '100%',
  },
  joinSection: {
    width: '100%',
    alignItems: 'center',
  },
  noAccount: {
    ...textStyles.caption,
    color: '#9A98A2',
    marginTop: spacing[3],
    textAlign: 'center',
  },
  stateCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing[6],
    marginTop: spacing[6],
    ...shadow.soft,
  },
  stateTitle: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '600',
    fontSize: 21,
    color: colors.ink,
  },
  stateBody: {
    ...textStyles.body,
    color: colors.muted,
    marginTop: spacing[2],
    lineHeight: 22,
  },
  endedSection: {
    width: '100%',
  },
  viewAlbumBtn: {
    marginTop: spacing[3],
  },
});
