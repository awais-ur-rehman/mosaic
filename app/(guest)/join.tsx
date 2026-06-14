import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import { colors, textStyles, spacing, radii, shadow } from '@/theme';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TextInput } from '@/components/ui/TextInput';
import { supabase } from '@/lib/supabase';
import { getDeviceToken } from '@/lib/device-token';
import * as SecureStore from 'expo-secure-store';
import { Ionicons } from '@expo/vector-icons';

// Large stacked cover used on join + waiting screens
function LargeStackedCover({ urls }: { urls: [string, string, string] }) {
  return (
    <View style={cover.container}>
      <Image source={{ uri: urls[0] }} style={[cover.photo, { left: 4, top: 30, transform: [{ rotate: '-8deg' }] }]} />
      <Image source={{ uri: urls[1] }} style={[cover.photo, { right: 4, top: 22, transform: [{ rotate: '8deg' }] }]} />
      <Image source={{ uri: urls[2] }} style={[cover.photo, cover.photoTop, { left: 29, top: 8, transform: [{ rotate: '-1deg' }] }]} />
    </View>
  );
}

const cover = StyleSheet.create({
  container: { width: 210, height: 238, position: 'relative' },
  photo: {
    position: 'absolute',
    width: 150,
    height: 186,
    borderRadius: 18,
    borderWidth: 5,
    borderColor: '#fff',
    shadowColor: '#141318',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.16,
    shadowRadius: 32,
    elevation: 8,
  },
  photoTop: { width: 152, height: 190 },
});

const DEMO_URLS: [string, string, string] = [
  'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?w=420&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?w=420&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1519225421980-715cb0215aed?w=420&q=70&auto=format&fit=crop',
];

export default function JoinScreen() {
  const { code: codeParam } = useLocalSearchParams<{ code?: string }>();
  const [displayName, setDisplayName] = useState('');
  const [joinCode, setJoinCode] = useState(codeParam ?? '');

  const { data: eventInfo } = useQuery({
    queryKey: ['event-by-code', joinCode],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_event_by_code', {
        p_join_code: joinCode.trim().toLowerCase(),
      });
      if (error) throw error;
      return data?.[0] ?? null;
    },
    enabled: joinCode.trim().length >= 4,
    retry: false,
  });

  const { mutate: joinEvent, isPending } = useMutation({
    mutationFn: async () => {
      if (!displayName.trim()) throw new Error('Enter your name to join');
      if (!eventInfo) throw new Error('Event not found');

      const deviceToken = await getDeviceToken();

      const { data, error } = await supabase.rpc('join_event', {
        p_join_code: joinCode.trim().toLowerCase(),
        p_display_name: displayName.trim(),
        p_device_token: deviceToken,
      });

      if (error) {
        if (error.message.includes('EVENT_FULL')) throw new Error('EVENT_FULL');
        if (error.message.includes('EVENT_ENDED')) throw new Error('EVENT_ENDED');
        if (error.message.includes('EVENT_NOT_FOUND')) throw new Error('EVENT_NOT_FOUND');
        throw error;
      }

      const guest = data as { id: string };
      await SecureStore.setItemAsync(`guest_id_${eventInfo.id}`, guest.id);
      await SecureStore.setItemAsync(`guest_display_name_${eventInfo.id}`, displayName.trim());
      return { guestId: guest.id, eventId: eventInfo.id };
    },
    onSuccess: ({ eventId }) => {
      router.replace({ pathname: '/(guest)/events/[eventId]/upload', params: { eventId } });
    },
    onError: (err: Error) => {
      if (err.message === 'EVENT_FULL') {
        Alert.alert('Event is full', 'The guest limit has been reached. Ask the couple to raise it.');
      } else if (err.message === 'EVENT_ENDED') {
        Alert.alert('Event ended', 'Uploads are closed.');
      } else if (err.message === 'EVENT_NOT_FOUND') {
        Alert.alert('Not found', "We couldn't find this event. Check the code and try again.");
      } else {
        Alert.alert('Error', err.message);
      }
    },
  });

  const isActive = eventInfo && !eventInfo.is_full && !eventInfo.has_ended;
  const isFull = eventInfo?.is_full && !eventInfo?.has_ended;
  const hasEnded = eventInfo?.has_ended;

  const closeDateStr = eventInfo
    ? new Date(eventInfo.upload_close_at).toLocaleDateString('en-US', {
        weekday: 'short', day: 'numeric', month: 'short',
      })
    : null;

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.topBar}>
          <IconButton onPress={() => router.back()} size={40}>
            <Ionicons name="chevron-back" size={20} color={colors.ink} />
          </IconButton>
          {!codeParam && (
            <Pressable style={styles.scanBtn} onPress={() => router.push('/(guest)/scan' as any)}>
              <Ionicons name="qr-code-outline" size={20} color={colors.iris} />
              <Text style={styles.scanText}>Scan QR</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.content}>
          {/* Stacked cover */}
          <LargeStackedCover urls={DEMO_URLS} />

          {/* Event title or generic */}
          <Text style={styles.eventName}>
            {eventInfo ? eventInfo.name : 'Join an event'}
          </Text>
          <Text style={styles.eventSub}>
            {eventInfo
              ? `${closeDateStr} · you're invited to add photos`
              : "Enter the code from your invite."}
          </Text>

          {/* Code input — only show if no deep-link code */}
          {!codeParam && (
            <TextInput
              value={joinCode}
              onChangeText={(v) => setJoinCode(v.toLowerCase())}
              placeholder="6-character code"
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.field}
            />
          )}

          {/* ACTIVE — name input + join */}
          {isActive && (
            <View style={styles.joinSection}>
              <View style={styles.nameField}>
                <Text style={styles.nameLabel}>Your name</Text>
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="e.g. Priya"
                  autoFocus={!!codeParam}
                  style={styles.namInput}
                />
              </View>
              <Button
                label="Join event"
                onPress={() => joinEvent()}
                loading={isPending}
              />
              <Text style={styles.noAccount}>No account needed · just a name.</Text>
            </View>
          )}

          {/* FULL */}
          {isFull && (
            <View style={styles.stateCard}>
              <Text style={styles.stateTitle}>This event is full.</Text>
              <Text style={styles.stateBody}>
                The guest limit has been reached. Ask the couple to raise it to let more people in.
              </Text>
            </View>
          )}

          {/* ENDED */}
          {hasEnded && (
            <View style={styles.endedSection}>
              <View style={styles.stateCard}>
                <Text style={styles.stateTitle}>This event has ended.</Text>
                <Text style={styles.stateBody}>
                  Uploads are closed — but the album is open.
                </Text>
              </View>
              <Button
                label="View album"
                variant="dark"
                onPress={() => router.push({
                  pathname: '/(guest)/events/[eventId]/album',
                  params: { eventId: eventInfo!.id },
                })}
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
  container: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    paddingBottom: spacing[2],
  },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: colors.irisTint,
  },
  scanText: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 14,
    color: colors.iris,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing[8],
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
    fontSize: 13.5,
  },
  field: { marginTop: spacing[6], width: '100%' },
  joinSection: { width: '100%', marginTop: spacing[6] },
  nameField: { marginBottom: spacing[3] },
  nameLabel: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 10.5,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: '#9A98A2',
    marginBottom: spacing[2],
    marginLeft: 2,
  },
  namInput: {},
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
  endedSection: { width: '100%' },
  viewAlbumBtn: { marginTop: spacing[3] },
});
