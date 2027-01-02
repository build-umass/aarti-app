'use client';

import { useEffect, useState } from 'react';
import { callApi } from '@/lib/api';
import { toastError, toastSuccess } from '@/hooks/use-toast';

type Fields = { topic: string; title: string };
type Stored<Draft> = Draft & { id: number };

function jsonBody(method: 'POST' | 'PUT', body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

/**
 * The items behind one admin page, and the state of its editor and confirmations.
 * `noun` names the item in messages and is also its backend route.
 */
export function useContent<Draft extends Fields>({
  noun,
  plural,
  blank,
  toDraft,
  clean = (draft) => draft,
}: {
  noun: string;
  plural: string;
  blank: Draft;
  /** Picks the editable fields, so that database fields are not sent back. */
  toDraft: (item: Stored<Draft>) => Draft;
  /** Tidies a draft before it is saved. */
  clean?: (draft: Draft) => Draft;
}) {
  const label = noun[0].toUpperCase() + noun.slice(1);
  const [items, setItems] = useState<Array<Stored<Draft>>>([]);
  const [loading, setLoading] = useState(true);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [draft, setDraft] = useState(blank);
  const [editing, setEditing] = useState<Stored<Draft> | null>(null);
  const [toSave, setToSave] = useState<Stored<Draft> | null>(null);
  const [toDelete, setToDelete] = useState<Stored<Draft> | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const response = await callApi(`/${noun}`, `Failed to fetch ${plural}`);
        setItems(await response.json());
      } catch (error) {
        console.error(`Error fetching ${plural}:`, error);
        toastError(`Failed to load ${plural} from the server`);
      } finally {
        setLoading(false);
      }
    })();
  }, [noun, plural]);

  const change = (fields: Partial<Draft>) => setDraft((previous) => ({ ...previous, ...fields }));

  const setEditorOpen = (open: boolean) => {
    setIsEditorOpen(open);
    if (!open) {
      setEditing(null);
      setDraft(blank);
    }
  };

  const edit = (item: Stored<Draft>) => {
    setEditing(item);
    setDraft(toDraft(item));
    setIsEditorOpen(true);
  };

  const askToSave = () => {
    const id = editing ? editing.id : Math.max(0, ...items.map((item) => item.id)) + 1;
    setToSave({ id, ...clean(draft) });
  };

  const save = async () => {
    try {
      if (editing) {
        const response = await callApi(
          `/${noun}/${editing.id}`,
          `Failed to update ${noun}`,
          jsonBody('PUT', toSave)
        );
        const updated = await response.json();
        setItems((previous) => previous.map((item) => (item.id === editing.id ? updated : item)));
        toastSuccess(`${label} updated successfully`);
      } else {
        const response = await callApi(
          `/${noun}`,
          `Failed to create ${noun}`,
          jsonBody('POST', toSave)
        );
        const created = await response.json();
        setItems((previous) => [...previous, created]);
        toastSuccess(`${label} created successfully`);
      }
      setToSave(null);
      setEditorOpen(false);
    } catch (error) {
      console.error(`Error saving ${noun}:`, error);
      toastError(`Failed to save ${noun}`);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    try {
      await callApi(`/${noun}/${toDelete.id}`, `Failed to delete ${noun}`, { method: 'DELETE' });
      setItems((previous) => previous.filter((item) => item.id !== toDelete.id));
      toastSuccess(`${label} deleted successfully`);
      setToDelete(null);
    } catch (error) {
      console.error(`Error deleting ${noun}:`, error);
      toastError(`Failed to delete ${noun}`);
    }
  };

  return {
    noun,
    plural,
    label,
    items,
    setItems,
    loading,
    isEditorOpen,
    setEditorOpen,
    draft,
    change,
    editing,
    setEditing,
    edit,
    toSave,
    setToSave,
    askToSave,
    save,
    toDelete,
    setToDelete,
    remove,
  };
}

export type Content<Draft extends Fields> = ReturnType<typeof useContent<Draft>>;
export type { Fields, Stored };
