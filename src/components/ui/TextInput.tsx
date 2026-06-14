import React, { forwardRef } from 'react';
import {
  TextInput as RNTextInput,
  TextInputProps as RNTextInputProps,
  StyleSheet,
  View,
  Text,
  ViewStyle,
} from 'react-native';
import { colors, radii, textStyles, spacing } from '@/theme';

interface TextInputProps extends Omit<RNTextInputProps, 'style'> {
  label?: string;
  style?: ViewStyle;
}

export const TextInput = forwardRef<RNTextInput, TextInputProps>(
  ({ label, style, ...props }, ref) => {
    return (
      <View style={[styles.wrapper, style]}>
        {label ? <Text style={styles.label}>{label}</Text> : null}
        <RNTextInput
          ref={ref}
          style={styles.input}
          placeholderTextColor={colors.muted}
          {...props}
        />
      </View>
    );
  }
);

TextInput.displayName = 'TextInput';

const styles = StyleSheet.create({
  wrapper: {} as ViewStyle,
  label: {
    ...textStyles.label,
    textTransform: 'uppercase',
    color: '#9A98A2',
    marginBottom: spacing[2],
    marginLeft: 2,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radii.input,
    paddingVertical: 15,
    paddingHorizontal: spacing[4],
    fontSize: 16,
    color: colors.ink,
    fontFamily: 'HankenGrotesk',
  },
});
