import React from 'react';
import { View, StyleSheet, ViewStyle, ImageStyle } from 'react-native';
import { Image } from 'expo-image';

interface StackedCoverProps {
  urls: [string, string, string];
  size?: number;
  style?: ViewStyle;
}

export function StackedCover({ urls, size = 84, style }: StackedCoverProps) {
  const photoW = size * 0.69;
  const photoH = size * 0.857;

  return (
    <View style={[{ width: size, height: size }, style]}>
      <Image
        source={{ uri: urls[0] }}
        style={[
          styles.photo,
          {
            width: photoW,
            height: photoH,
            left: 1,
            top: size * 0.083,
            transform: [{ rotate: '-9deg' }],
          },
        ]}
        contentFit="cover"
        transition={200}
      />
      <Image
        source={{ uri: urls[1] }}
        style={[
          styles.photo,
          {
            width: photoW,
            height: photoH,
            right: 1,
            top: size * 0.06,
            transform: [{ rotate: '8deg' }],
          },
        ]}
        contentFit="cover"
        transition={200}
      />
      <Image
        source={{ uri: urls[2] }}
        style={[
          styles.photo,
          {
            width: photoW + 2,
            height: photoH + 4,
            left: size * 0.155,
            top: size * 0.024,
            transform: [{ rotate: '-1deg' }],
          },
        ]}
        contentFit="cover"
        transition={200}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  photo: {
    position: 'absolute',
    borderRadius: 11,
    borderWidth: 3,
    borderColor: '#fff',
  } as ImageStyle,
});
