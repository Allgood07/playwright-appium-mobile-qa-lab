import React, { useRef, useState } from 'react';
import { Button, Keyboard, Platform, StyleSheet, Text, TextInput, View } from 'react-native';

const isIOS = Platform.OS === 'ios';
const apiBase = isIOS ? 'http://localhost:3100' : 'http://10.0.2.2:3100';

// On iOS keep the visible accessibility label and set the native identifier separately.
const locator = (id: string) => isIOS ? { testID: id } : { accessibilityLabel: id };

type Submission = { submissionId: string; text: string };
type Delivery = {
  submission: Submission;
  state: 'sending' | 'unconfirmed' | 'confirmed' | 'rejected';
};

export default function App({ runId }: { runId?: string | null }) {
  const [draft, setDraft] = useState('');
  const [delivery, setDelivery] = useState<Delivery>();
  const sequence = useRef(0);
  const inFlight = useRef(false);

  async function deliver(submission: Submission) {
    if (!runId || inFlight.current) return;
    inFlight.current = true;
    setDelivery({ submission, state: 'sending' });
    try {
      const response = await fetch(`${apiBase}/runs/${encodeURIComponent(runId)}/submissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(submission),
      });
      setDelivery({ submission, state: response.ok ? 'confirmed' : 'rejected' });
    } catch {
      setDelivery({ submission, state: 'unconfirmed' });
    } finally {
      inFlight.current = false;
    }
  }

  function sendNew() {
    const text = draft.trim();
    if (!runId || !text || inFlight.current) return;
    Keyboard.dismiss();
    // Each lab run owns one app launch. New submissions have distinct IDs, even for identical text.
    void deliver({ submissionId: `${runId}:${++sequence.current}`, text });
  }

  const canEdit = delivery?.state !== 'sending' && delivery?.state !== 'unconfirmed';

  return (
    <View style={styles.screen}>
      <Text accessible {...locator('mobile-qa-lab-ready')} style={styles.title}>
        Mobile QA Lab is ready
      </Text>
      {runId && (
        <View style={styles.form}>
          <Text style={styles.copy}>Поручение</Text>
          <TextInput
            {...locator('assignment-input')}
            style={styles.input}
            value={draft}
            onChangeText={text => { setDraft(text); setDelivery(undefined); }}
            editable={canEdit}
            maxLength={200}
          />
          <Button title="Отправить" {...locator('assignment-send')} disabled={!draft.trim() || !canEdit} onPress={sendNew} />
          {delivery?.state === 'unconfirmed' && (
            <>
              <Text accessible {...locator('assignment-unconfirmed')} style={styles.copy}>
                Подтверждение не получено
              </Text>
              <Button title="Повторить" {...locator('assignment-retry')} onPress={() => void deliver(delivery.submission)} />
            </>
          )}
          {delivery?.state === 'confirmed' && (
            <Text accessible {...locator('assignment-confirmed')} style={styles.copy}>
              Поручение принято
            </Text>
          )}
          {delivery?.state === 'sending' && <Text style={styles.copy}>Отправка…</Text>}
          {delivery?.state === 'rejected' && <Text style={styles.copy}>Сервер отклонил поручение</Text>}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', padding: 24 },
  title: { color: '#111', fontSize: 24 },
  form: { alignSelf: 'stretch', gap: 12, marginTop: 24 },
  input: { color: '#111', borderColor: '#777', borderWidth: 1, padding: 12 },
  copy: { color: '#111', fontSize: 16 },
});
