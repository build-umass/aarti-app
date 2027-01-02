import { FileText, Save, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ButtonLook } from '@/components/ui';
import { KINDS } from '@/lib/content';
import type { Item } from '@/lib/content';

/** What the page asks before it changes an item, and the request that a yes sends. */
export interface Question {
  title: string;
  text: string;
  action: string;
  icon: LucideIcon;
  look: ButtonLook;
  path: string;
  init: RequestInit;
  done: string;
  failed: string;
}

export type QuestionKind = 'save' | 'delete' | 'publish';

const withoutBlankOptions = (item: Item) =>
  item.kind === 'quiz'
    ? { ...item, options: item.options.filter((option) => option.trim() !== '') }
    : item;

export function question(kind: QuestionKind, item: Item): Question {
  const { label } = KINDS[item.kind];
  const name = `the ${item.kind} "${item.title}"`;
  switch (kind) {
    case 'save': {
      const isNew = item.id === 0;
      return {
        title: 'Confirm Save',
        text: `Are you sure you want to ${isNew ? 'create' : 'save changes to'} ${name}?`,
        action: 'Save',
        icon: Save,
        look: 'default',
        path: isNew ? '' : `/${item.id}`,
        init: {
          method: isNew ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(withoutBlankOptions(item)),
        },
        done: `${label} ${isNew ? 'created' : 'updated'} successfully`,
        failed: `Failed to save ${item.kind}`,
      };
    }
    case 'delete':
      return {
        title: 'Confirm Deletion',
        text: `Are you sure you want to delete ${name}? This action cannot be undone.`,
        action: 'Delete',
        icon: Trash2,
        look: 'destructive',
        path: `/${item.id}`,
        init: { method: 'DELETE' },
        done: `${label} deleted successfully`,
        failed: `Failed to delete ${item.kind}`,
      };
    case 'publish':
      return {
        title: 'Publish to Quizzes',
        text: `Are you sure you want to publish ${name} to the quizzes section? This will create a quiz item from this resource.`,
        action: 'Publish',
        icon: FileText,
        look: 'default',
        path: `/${item.id}/publish`,
        init: { method: 'POST' },
        done: 'Resource published to quizzes successfully',
        failed: 'Failed to publish resource',
      };
  }
}
