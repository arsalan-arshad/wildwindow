/**
 * Scenes whose native header is hidden (tab screens on iOS/Android, onboarding)
 * must pad the notch / status bar themselves; a visible header already does it.
 */
export function sceneTopInset(headerShown: boolean, topInset: number): number {
  return headerShown ? 0 : Math.max(0, topInset);
}
