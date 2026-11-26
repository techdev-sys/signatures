import {
  Pressable as NativePressable,
  type PressableProps,
  type PressableStateCallbackType,
} from 'react-native';

/**
 * Drop-in replacement for React Native's Pressable that gives every button
 * visible feedback (fades while held) so taps clearly register.
 */
export function Pressable({ style, disabled, ...props }: PressableProps) {
  return (
    <NativePressable
      {...props}
      disabled={disabled}
      style={(state: PressableStateCallbackType) => [
        typeof style === 'function' ? style(state) : style,
        state.pressed && !disabled ? { opacity: 0.55 } : null,
      ]}
    />
  );
}
