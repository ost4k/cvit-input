/** Resolve a Haptics token while the Input action is being dispatched. */
export function createFeedbackBridge(input, haptics) {
  return event => {
    if (event.phase !== 'press') return undefined;
    let source = event.source;
    if (source.kind === 'gamepad') {
      const index = input.getControllerIndex?.(source);
      if (index === undefined) return undefined;
      source = haptics.getGamepadTarget(index);
      // No alternate hardware should vibrate when the original pad is unavailable.
      if (!source) return undefined;
    }
    return effect => haptics.play(effect, { source });
  };
}
