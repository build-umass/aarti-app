import { BookOpen, HelpCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface Common {
  /** 0 until the server gives the item its number. */
  id: number;
  topic: string;
  title: string;
}

export interface Quiz extends Common {
  kind: 'quiz';
  question: string;
  options: Array<string>;
  correctAnswer: string;
  feedback: string;
}

export interface Resource extends Common {
  kind: 'resource';
  content: string;
  isPublished: boolean;
}

export type Item = Quiz | Resource;
/** Also the item's name in messages and its route on the backend. */
export type Kind = Item['kind'];

interface KindText {
  label: string;
  plural: string;
  heading: string;
  intro: string;
  createLabel: string;
  editorTitle: string;
  editorIntro: string;
  editorWidth: string;
  icon: LucideIcon;
  blank: Item;
}

export const KINDS: Record<Kind, KindText> = {
  quiz: {
    label: 'Quiz',
    plural: 'quizzes',
    heading: 'Quizzes',
    intro: 'Write questions with options and feedback for learners to practice.',
    createLabel: 'Create Quiz',
    editorTitle: 'Create New Quiz',
    editorIntro: '',
    editorWidth: 'max-w-2xl',
    icon: HelpCircle,
    blank: {
      kind: 'quiz',
      id: 0,
      topic: '',
      title: '',
      question: '',
      options: ['', '', '', ''],
      correctAnswer: '',
      feedback: '',
    },
  },
  resource: {
    label: 'Resource',
    plural: 'resources',
    heading: 'Resources',
    intro: 'Supporting material learners read alongside their quizzes.',
    createLabel: 'Add Resource',
    editorTitle: 'Add New Resource',
    editorIntro: 'Upload a PDF file or manually enter resource content',
    editorWidth: 'max-w-4xl',
    icon: BookOpen,
    blank: { kind: 'resource', id: 0, topic: '', title: '', content: '', isPublished: false },
  },
};
