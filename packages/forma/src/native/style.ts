import type { TextStyle } from 'react-native';

/** Numeric token weight as the string React Native expects. */
export const fontWeight = (value: number): TextStyle['fontWeight'] =>
  String(value) as TextStyle['fontWeight'];
