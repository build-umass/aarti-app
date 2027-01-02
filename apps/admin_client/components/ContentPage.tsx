'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import { Edit, Filter, Plus, Save, Trash2, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { Content, Fields, Stored } from '@/hooks/use-content';

/** The list, topic filter, editor and confirmations that the quizzes and resources pages share. */
export default function ContentPage<Draft extends Fields>({
  content,
  heading,
  intro,
  createLabel,
  editorTitle,
  editorIntro,
  editorWidth,
  emptyIcon: EmptyIcon,
  fields,
  cardHeader,
  cardBody,
  cardAction,
}: {
  content: Content<Draft>;
  heading: string;
  intro: string;
  createLabel: string;
  editorTitle: string;
  editorIntro?: string;
  editorWidth: string;
  emptyIcon: LucideIcon;
  /** The editor's fields below topic and title. */
  fields: ReactNode;
  cardHeader: (item: Stored<Draft>) => ReactNode;
  cardBody: (item: Stored<Draft>) => ReactNode;
  cardAction?: (item: Stored<Draft>) => ReactNode;
}) {
  const { noun, plural, label, items, draft, change, editing } = content;
  const [selectedTopic, setSelectedTopic] = useState('all');
  const [newTopic, setNewTopic] = useState('');
  const [isAddingTopic, setIsAddingTopic] = useState(false);

  const topics = Array.from(new Set(items.map((item) => item.topic)));
  const topicItems = topics.map((topic) => (
    <SelectItem key={topic} value={topic}>
      {topic}
    </SelectItem>
  ));
  const shown =
    selectedTopic === 'all' ? items : items.filter((item) => item.topic === selectedTopic);

  // Partial<Draft> cannot be built from literal keys while Draft is generic.
  const changeField = (field: Partial<Fields>) => change(field as Partial<Draft>);

  const addTopic = () => {
    const topic = newTopic.trim();
    if (topic && !topics.includes(topic)) {
      changeField({ topic });
      setNewTopic('');
      setIsAddingTopic(false);
    }
  };

  return (
    <div>
      <div className="rise mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-primary sm:text-4xl">
            {heading}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{intro}</p>
        </div>
        <Dialog open={content.isEditorOpen} onOpenChange={content.setEditorOpen}>
          <DialogTrigger asChild>
            <Button className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              {createLabel}
            </Button>
          </DialogTrigger>
          <DialogContent className={`${editorWidth} max-h-[90vh] overflow-y-auto`}>
            <DialogHeader>
              <DialogTitle>{editing ? `Edit ${label}` : editorTitle}</DialogTitle>
              {editorIntro && <DialogDescription>{editorIntro}</DialogDescription>}
            </DialogHeader>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                content.askToSave();
              }}
              className="space-y-4"
            >
              <Field label="Topic">
                {(control) =>
                  isAddingTopic ? (
                    <div className="flex gap-2">
                      <Input
                        value={newTopic}
                        onChange={(e) => setNewTopic(e.target.value)}
                        placeholder="Enter new topic"
                      />
                      <Button type="button" onClick={addTopic}>
                        Add
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsAddingTopic(false)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Select
                        value={draft.topic}
                        onValueChange={(topic) => changeField({ topic })}
                      >
                        <SelectTrigger {...control}>
                          <SelectValue placeholder="Select a topic" />
                        </SelectTrigger>
                        <SelectContent>{topicItems}</SelectContent>
                      </Select>
                      <Button type="button" variant="outline" onClick={() => setIsAddingTopic(true)}>
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                  )
                }
              </Field>
              <Field label="Title">
                {(control) => (
                  <Input
                    {...control}
                    name="title"
                    placeholder={`${label} title`}
                    value={draft.title}
                    onChange={(e) => changeField({ title: e.target.value })}
                  />
                )}
              </Field>
              {fields}
              <Button type="submit" className="w-full">
                <Save className="h-4 w-4 mr-2" />
                {editing ? 'Save Changes' : `Create ${label}`}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">Filter by Topic:</span>
        </div>
        <Select value={selectedTopic} onValueChange={setSelectedTopic}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="Select a topic" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Topics</SelectItem>
            {topicItems}
          </SelectContent>
        </Select>
      </div>

      {content.loading ? (
        <div className="text-center py-10">Loading {plural}...</div>
      ) : shown.length === 0 ? (
        <Card className="rounded-xl border-border/70 shadow-sm">
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-primary">
              <EmptyIcon className="h-6 w-6" />
            </span>
            <p className="text-sm text-muted-foreground">
              {selectedTopic === 'all'
                ? `No ${plural} found. Create your first ${noun}!`
                : `No ${plural} found for topic "${selectedTopic}"`}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {shown.map((item) => (
            <Card key={item.id} className="rounded-xl border-border/70 shadow-sm">
              <CardHeader>{cardHeader(item)}</CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-2">Topic: {item.topic}</p>
                {cardBody(item)}
              </CardContent>
              <CardFooter className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => content.edit(item)}>
                  <Edit className="h-4 w-4 mr-2" />
                  Edit
                </Button>
                {cardAction?.(item)}
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => content.setToDelete(item)}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={content.toDelete !== null}
        title="Confirm Deletion"
        action="Delete"
        icon={Trash2}
        variant="destructive"
        onConfirm={content.remove}
        onCancel={() => content.setToDelete(null)}
      >
        Are you sure you want to delete the {noun} &quot;{content.toDelete?.title}&quot;? This action
        cannot be undone.
      </ConfirmDialog>

      <ConfirmDialog
        open={content.toSave !== null}
        title="Confirm Save"
        action="Save"
        icon={Save}
        onConfirm={content.save}
        onCancel={() => content.setToSave(null)}
      >
        Are you sure you want to {editing ? 'save changes to' : 'create'} the {noun} &quot;
        {content.toSave?.title}&quot;?
      </ConfirmDialog>
    </div>
  );
}
