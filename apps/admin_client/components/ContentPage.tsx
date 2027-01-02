'use client';

import { useEffect, useState } from 'react';
import { Filter, Plus } from 'lucide-react';
import Editor from '@/components/Editor';
import ItemCard, { CARD } from '@/components/ItemCard';
import { useToast } from '@/components/Toaster';
import { Button, Modal, Select } from '@/components/ui';
import type { ModalContent } from '@/components/ui';
import { loadItems, sendItem } from '@/lib/api';
import { KINDS } from '@/lib/content';
import type { Item, Kind } from '@/lib/content';
import { question } from '@/lib/questions';
import type { QuestionKind } from '@/lib/questions';

/** What is open over the list. `save` asks its question on top of the editor. */
type View = { kind: 'list' } | { kind: 'edit'; item: Item } | Asking;
type Asking = { kind: QuestionKind; item: Item };

const LIST: View = { kind: 'list' };

/** The list, topic filter, editor and questions of the quizzes page or the resources page. */
export default function ContentPage({ kind }: { kind: Kind }) {
  const page = KINDS[kind];
  const { label, plural, icon: EmptyIcon } = page;
  const notify = useToast();
  const [items, setItems] = useState<Array<Item> | 'loading'>('loading');
  const [shownTopic, setShownTopic] = useState('all');
  const [view, setView] = useState<View>(LIST);

  useEffect(() => {
    void loadItems(kind).then((answer) => {
      setItems(answer.kind === 'ok' ? answer.value : []);
      if (answer.kind === 'failed') {
        notify({ kind: 'error', message: `Failed to load ${plural} from the server` });
      }
    });
  }, [kind, plural, notify]);

  const loaded = items === 'loading' ? [] : items;
  const topics = [...new Set(loaded.map((item) => item.topic))];
  const shown = loaded.filter((item) => shownTopic === 'all' || item.topic === shownTopic);

  /** Takes out the item with this id, and puts in what the server saved. */
  const replace = (id: number, saved: Array<Item>) =>
    setItems((current) =>
      (current === 'loading' ? [] : current)
        .filter((item) => item.id !== id)
        .concat(saved)
        .toSorted((a, b) => a.id - b.id)
    );

  const answerYes = async (asking: Asking) => {
    const { path, init, done, failed } = question(asking.kind, asking.item);
    const answer = await sendItem(kind, path, init);
    if (answer.kind === 'failed') {
      notify({ kind: 'error', message: failed });
      return;
    }
    replace(asking.item.id, asking.kind === 'delete' ? [] : [answer.value]);
    notify({ kind: 'success', message: done });
    setView(LIST);
  };

  const editorContent = (): ModalContent | null => {
    if (view.kind !== 'edit' && view.kind !== 'save') return null;
    const { item } = view;
    return {
      title: item.id === 0 ? page.editorTitle : `Edit ${label}`,
      description: page.editorIntro,
      body: (
        <Editor
          item={item}
          topics={topics}
          onChange={(changed) => setView({ kind: 'edit', item: changed })}
          onUploaded={(created) => {
            replace(created.id, [created]);
            // The upload already stored a resource, so the form now edits that one. The topic and
            // title may have changed since, and another item may be open.
            setView((now) =>
              (now.kind === 'edit' || now.kind === 'save') && now.item.id === item.id
                ? { ...now, item: { ...created, topic: now.item.topic, title: now.item.title } }
                : now
            );
          }}
          onSubmit={() => setView({ kind: 'save', item })}
        />
      ),
    };
  };

  const questionContent = (): ModalContent | null => {
    if (view.kind === 'list' || view.kind === 'edit') return null;
    const { title, text, action, icon: Icon, look } = question(view.kind, view.item);
    return {
      title,
      description: text,
      body: (
        <div className="flex flex-col-reverse space-x-2 sm:flex-row sm:justify-start">
          <Button look={look} onClick={() => void answerYes(view)}>
            <Icon className="h-4 w-4 mr-2" />
            {action}
          </Button>
          <Button look="outline" onClick={closeQuestion}>
            Cancel
          </Button>
        </div>
      ),
    };
  };

  const closeQuestion = () =>
    setView((now) => (now.kind === 'save' ? { ...now, kind: 'edit' } : LIST));

  return (
    <div>
      <div className="rise mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-primary sm:text-4xl">
            {page.heading}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{page.intro}</p>
        </div>
        <Modal
          content={editorContent()}
          onOpenChange={(open) => setView(open ? { kind: 'edit', item: page.blank } : LIST)}
          trigger={
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              {page.createLabel}
            </Button>
          }
          className={`${page.editorWidth} max-h-[90vh] overflow-y-auto`}
        />
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">Filter by Topic:</span>
        </div>
        <Select
          value={shownTopic}
          onChange={setShownTopic}
          options={[
            { value: 'all', label: 'All Topics' },
            ...topics.map((value) => ({ value, label: value })),
          ]}
          className="w-[200px]"
        />
      </div>

      {items === 'loading' && <div className="text-center py-10">Loading {plural}...</div>}
      {items !== 'loading' && shown.length === 0 && (
        <div className={`${CARD} flex flex-col items-center gap-3 px-6 py-14 text-center`}>
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-primary">
            <EmptyIcon className="h-6 w-6" />
          </span>
          <p className="text-sm text-muted-foreground">
            {shownTopic === 'all'
              ? `No ${plural} found. Create your first ${kind}!`
              : `No ${plural} found for topic "${shownTopic}"`}
          </p>
        </div>
      )}
      {shown.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {shown.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              onPick={(action) => setView({ kind: action, item })}
            />
          ))}
        </div>
      )}

      <Modal
        content={questionContent()}
        onOpenChange={closeQuestion}
        className="max-w-lg sm:max-w-md"
      />
    </div>
  );
}
