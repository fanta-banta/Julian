import React from 'react';
import { Text } from 'react-native';
import { styles } from '../ui';
import type { AppPickerProps } from './types';

export type { AppPickerProps };

export function AppPicker(_props: AppPickerProps) {
  return <Text style={styles.text}>Die App-Auswahl gibt es nur auf iPhone und Android-Handys.</Text>;
}
