import React, { useEffect, useRef, useState } from 'react';
import { Button, Keyboard, NativeModules, Platform, StyleSheet, Text, TextInput, View } from 'react-native';

const isIOS = Platform.OS === 'ios';
const isAndroid = Platform.OS === 'android';
const pendingStore = NativeModules.PendingAssignments as {
  read: (runId: string) => Promise<string | null>;
  write: (runId: string, snapshot: string) => Promise<void>;
} | undefined;
const apiBase = isIOS ? 'http://localhost:3100' : 'http://10.0.2.2:3100';

// On iOS keep the visible accessibility label and set the native identifier separately.
const locator = (id: string) => isIOS ? { testID: id } : { accessibilityLabel: id };

type Submission = { submissionId: string; text: string };
type SavedRun = { sequence: number; pending: Submission | null };
type Delivery = {
  submission: Submission;
  state: 'sending' | 'unconfirmed' | 'confirmed' | 'rejected' | 'storage-error';
};

export default function App({ runId }: { runId?: string | null }) {
  const [draft, setDraft] = useState('');
  const [delivery, setDelivery] = useState<Delivery>();
  const [loadedRunId, setLoadedRunId] = useState<string>();
  const [readFailedRunId, setReadFailedRunId] = useState<string>();
  const sequence = useRef(0);
  const inFlight = useRef(false);
  const runReady = Boolean(runId) && (!isAndroid || loadedRunId === runId);

  useEffect(() => {
    if (!isAndroid || !runId) return;
    let mounted = true;
    async function restore(id: string) {
      try {
        if (!pendingStore) throw new Error('PendingAssignments is not registered');
        const raw = await pendingStore.read(id);
        if (!mounted) return;
        const snapshot: SavedRun = raw ? JSON.parse(raw) : { sequence: 0, pending: null };
        sequence.current = snapshot.sequence;
        setDraft(snapshot.pending?.text ?? '');
        setDelivery(snapshot.pending ? { submission: snapshot.pending, state: 'unconfirmed' } : undefined);
        // Hydration only restores UI state; no request is sent until the user taps Retry.
        setLoadedRunId(id);
      } catch {
        if (mounted) setReadFailedRunId(id);
      }
    }
    void restore(runId);
    return () => { mounted = false; };
  }, [runId]);

  async function deliver(submission: Submission) {
    if (!runId || !runReady || inFlight.current) return;
    inFlight.current = true;
    setDelivery({ submission, state: 'sending' });
    const save = async (pending: Submission | null) => {
      if (isAndroid) await pendingStore!.write(runId, JSON.stringify({ sequence: sequence.current, pending }));
    };
    try {
      await save(submission);
      let response: Response;
      try {
        response = await fetch(`${apiBase}/runs/${encodeURIComponent(runId)}/submissions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(submission),
        });
      } catch {
        setDelivery({ submission, state: 'unconfirmed' });
        return;
      }
      // A definite response ends the pending state. Keep just the sequence for a future new Send.
      await save(null);
      setDelivery({ submission, state: response.ok ? 'confirmed' : 'rejected' });
    } catch {
      setDelivery({ submission, state: 'storage-error' });
    } finally {
      inFlight.current = false;
    }
  }

  function sendNew() {
    const text = draft.trim();
    if (!runId || !text || inFlight.current) return;
    Keyboard.dismiss();
    // The local sequence belongs to the run, not to the submission text.
    void deliver({ submissionId: `${runId}:${++sequence.current}`, text });
  }

  const canEdit = delivery?.state !== 'sending' && delivery?.state !== 'unconfirmed';

  return (
    <View style={styles.screen}>
      <Text accessible {...locator('mobile-qa-lab-ready')} style={styles.title}>
        Mobile QA Lab is ready
      </Text>
      {runId && readFailedRunId === runId && <Text style={styles.copy}>Не удалось загрузить сохранённое поручение</Text>}
      {runReady && (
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
          {delivery?.state === 'storage-error' && <Text style={styles.copy}>Не удалось обновить локальное состояние поручения</Text>}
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
