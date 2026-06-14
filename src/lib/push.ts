import { supabase } from './supabase';

// Push token registration — requires EAS project ID + google-services.json
// Configure in Phase 6 before store release.
// The RPC calls are safe to make; tokens are just stored for when push is enabled.

export async function registerGuestPushToken(_eventId: string, _deviceToken: string) {
  // No-op until EAS + push certificates are configured
}

export async function registerHostPushToken(_eventId: string) {
  // No-op until EAS + push certificates are configured
}
