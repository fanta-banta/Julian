import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Button, colors, fonts } from './ui';

/**
 * Eigener Dialog statt Alert.alert: sieht in den App-Farben aus und funktioniert
 * auch in der Browser-Vorschau (dort gibt es kein natives Alert).
 * Gleiche Aufrufform wie Alert.alert(title, message, buttons).
 */
export type DialogButton = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
type DialogState = { title: string; message?: string; buttons: DialogButton[] };

let listener: ((d: DialogState | null) => void) | null = null;

export const Dialog = {
  alert(title: string, message?: string, buttons?: DialogButton[]) {
    listener?.({ title, message, buttons: buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }] });
  },
};

export function DialogHost() {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  useEffect(() => {
    listener = setDialog;
    return () => {
      listener = null;
    };
  }, []);

  const close = (b: DialogButton) => {
    setDialog(null);
    b.onPress?.();
  };

  return (
    <Modal visible={!!dialog} transparent animationType="fade" onRequestClose={() => setDialog(null)}>
      <View style={local.backdrop}>
        {dialog && (
          <View style={local.box} accessibilityRole="alert">
            <Text style={local.title}>{dialog.title}</Text>
            {dialog.message ? <Text style={local.message}>{dialog.message}</Text> : null}
            <View style={local.buttons}>
              {dialog.buttons.map((b) => (
                <Button
                  key={b.text}
                  label={b.text}
                  variant={b.style === 'cancel' ? 'ghost' : b.style === 'destructive' ? 'danger' : 'primary'}
                  onPress={() => close(b)}
                />
              ))}
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const local = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.backdrop, alignItems: 'center', justifyContent: 'center', padding: 24 },
  box: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.card,
    borderRadius: 28,
    padding: 26,
  },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 27, letterSpacing: -0.6, color: colors.text, marginBottom: 8 },
  message: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: colors.muted, marginBottom: 20 },
  buttons: { gap: 8 },
});
