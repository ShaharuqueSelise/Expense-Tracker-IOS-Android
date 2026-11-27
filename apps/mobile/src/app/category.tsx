import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Text } from 'react-native';

import * as manage from '@/db/manage';
import { useLedger } from '@/state/ledger';
import { space } from '@/theme';
import { BackHeader, Button, Card, Chips, Field, Muted, Note, Screen, styles as ui, useGoBack } from '@/ui';

/** Add a category (`?direction=`) or change one (`?id=`). */
export default function CategoryScreen() {
  const params = useLocalSearchParams<{ id?: string; direction?: string }>();
  const { categories, mutate } = useLedger();
  const goBack = useGoBack();

  const existing = params.id ? categories.find((c) => c.id === params.id) : undefined;
  const direction = existing?.direction ?? (params.direction === 'income' ? 'income' : 'expense');

  const [name, setName] = useState(existing?.name ?? '');
  const [essential, setEssential] = useState<'yes' | 'no'>(existing?.essential ? 'yes' : 'no');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (params.id && !existing) {
    return (
      <Screen>
        <BackHeader title="Category" />
        <Card style={{ padding: space.lg }}>
          <Muted>This category no longer exists.</Muted>
        </Card>
      </Screen>
    );
  }

  const trimmed = name.trim();
  const duplicate = categories.some(
    (c) => c.id !== existing?.id && c.direction === direction && c.name.toLowerCase() === trimmed.toLowerCase(),
  );
  const nameError = !trimmed ? 'Give the category a name' : duplicate ? 'You already have a category with this name' : null;
  const sameKind = categories.filter((c) => c.direction === direction);

  async function run(work: Parameters<typeof mutate>[0]) {
    if (saving) return;
    setSaving(true);
    setMessage(null);
    try {
      await mutate(work);
      goBack();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  function save() {
    setSubmitted(true);
    if (nameError) return;
    const isEssential = direction === 'expense' && essential === 'yes';
    void run((db) =>
      existing
        ? manage.updateCategory(db, existing.id, { name, essential: isEssential })
        : manage.addCategory(db, { name, direction, essential: isEssential }),
    );
  }

  function archive() {
    if (!existing) return;
    if (sameKind.length === 1) {
      setMessage('Keep at least one category of this kind.');
      return;
    }
    const text = 'It disappears from pickers and its budget is removed. Past entries keep the category.';
    const go = () => void run((db) => manage.archiveCategory(db, existing.id));
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(`Archive this category? ${text}`)) go();
      return;
    }
    Alert.alert('Archive this category?', text, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Archive', style: 'destructive', onPress: go },
    ]);
  }

  return (
    <Screen
      footer={
        <>
          {message ? <Text style={ui.error}>{message}</Text> : null}
          <Button
            label={saving ? 'Saving…' : existing ? 'Save changes' : 'Add category'}
            onPress={save}
            disabled={saving}
          />
          {existing ? (
            <Button label="Archive category" variant="danger" small onPress={archive} disabled={saving} />
          ) : null}
        </>
      }>
      <BackHeader
        title={existing ? 'Edit category' : direction === 'expense' ? 'New expense category' : 'New income category'}
      />
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder={direction === 'expense' ? 'Groceries' : 'Freelance'}
        maxLength={40}
        autoFocus={!existing}
        error={submitted ? nameError : null}
      />
      {direction === 'expense' ? (
        <>
          <Chips
            label="Kind of spending"
            options={[
              { value: 'yes', label: 'Essential' },
              { value: 'no', label: 'Optional' },
            ]}
            value={essential}
            onChange={setEssential}
          />
          <Note>
            This is a label for your own reference. Your daily amount uses the essentials figure you
            enter in Settings, not this label.
          </Note>
        </>
      ) : null}
    </Screen>
  );
}
