'use client';

import { HelpCircle, Minus, Plus } from 'lucide-react';
import ContentPage from '@/components/ContentPage';
import { Button } from '@/components/ui/button';
import { CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useContent } from '@/hooks/use-content';
import type { QuizItem } from '../../../../types';

type QuizDraft = Omit<QuizItem, 'id'>;

const BLANK: QuizDraft = {
  topic: '',
  title: '',
  question: '',
  options: ['', '', '', ''],
  correctAnswer: '',
  feedback: '',
};

export default function QuizzesPage() {
  const content = useContent<QuizDraft>({
    noun: 'quiz',
    plural: 'quizzes',
    blank: BLANK,
    toDraft: ({ topic, title, question, options, correctAnswer, feedback }) => ({
      topic,
      title,
      question,
      options,
      correctAnswer,
      feedback,
    }),
    clean: (draft) => ({
      ...draft,
      options: draft.options.filter((option) => option.trim() !== ''),
    }),
  });
  const { draft, change } = content;
  const { options } = draft;

  const fields = (
    <>
      <Field label="Question">
        {(control) => (
          <Textarea
            {...control}
            name="question"
            placeholder="Enter your question"
            value={draft.question}
            onChange={(e) => change({ question: e.target.value })}
          />
        )}
      </Field>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Label>Options</Label>
          <Button
            type="button"
            onClick={() => change({ options: [...options, ''] })}
            variant="outline"
            size="sm"
          >
            <Plus className="h-4 w-4 mr-1" /> Add Option
          </Button>
        </div>
        {options.map((option, index) => (
          <div key={index} className="flex gap-2">
            <Input
              placeholder={`Option ${index + 1}`}
              value={option}
              onChange={(e) => change({ options: options.with(index, e.target.value) })}
            />
            {options.length > 2 && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => change({ options: options.filter((_, i) => i !== index) })}
              >
                <Minus className="h-4 w-4" />
              </Button>
            )}
          </div>
        ))}
      </div>

      <Field
        label="Correct Answer"
        description="Select the correct answer from the options above"
      >
        {(control) => (
          <Select
            value={draft.correctAnswer}
            onValueChange={(correctAnswer) => change({ correctAnswer })}
          >
            <SelectTrigger {...control}>
              <SelectValue placeholder="Select correct answer" />
            </SelectTrigger>
            <SelectContent>
              {options.map(
                (option, index) =>
                  option.trim() && (
                    <SelectItem key={index} value={option}>
                      Option {index + 1}: {option}
                    </SelectItem>
                  )
              )}
            </SelectContent>
          </Select>
        )}
      </Field>

      <Field label="Feedback for Correct Answer">
        {(control) => (
          <Textarea
            {...control}
            name="feedback"
            placeholder="Provide encouraging feedback for correct answers"
            value={draft.feedback}
            onChange={(e) => change({ feedback: e.target.value })}
          />
        )}
      </Field>
    </>
  );

  return (
    <ContentPage
      content={content}
      heading="Quizzes"
      intro="Write questions with options and feedback for learners to practice."
      createLabel="Create Quiz"
      editorTitle="Create New Quiz"
      editorWidth="max-w-2xl"
      emptyIcon={HelpCircle}
      fields={fields}
      cardHeader={(quiz) => <CardTitle>{quiz.title}</CardTitle>}
      cardBody={(quiz) => (
        <>
          <p className="font-medium mb-2">{quiz.question}</p>
          <div className="space-y-2">
            {quiz.options.map((option, index) => (
              <div
                key={index}
                className={`p-2 rounded-md ${
                  option === quiz.correctAnswer ? 'bg-success-soft' : 'bg-secondary'
                }`}
              >
                Option {index + 1}: {option}
              </div>
            ))}
          </div>
          <details className="mt-4 text-sm">
            <summary className="font-medium cursor-pointer">View Feedback</summary>
            <p className="mt-2 p-2 bg-success-soft/60 rounded-md">{quiz.feedback}</p>
          </details>
        </>
      )}
    />
  );
}
