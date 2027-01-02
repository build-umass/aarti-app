import type { ReactNode } from 'react';
import { CheckCircle2, Edit, FileText, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui';
import type { Item, Quiz, Resource } from '@/lib/content';

function QuizBody({ quiz }: { quiz: Quiz }) {
  return (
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
  );
}

function ResourceBody({ resource: { content, isPublished } }: { resource: Resource }) {
  return (
    <>
      <details className="mt-4 text-sm">
        <summary className="font-medium cursor-pointer">View Content</summary>
        <div className="mt-2 p-2 bg-secondary rounded-md max-h-[200px] overflow-y-auto">
          <p className="whitespace-pre-wrap text-xs">
            {content.length > 500 ? `${content.slice(0, 500)}...` : content}
          </p>
        </div>
      </details>
      {isPublished && <p className="text-xs text-success mt-2">Published to quizzes</p>}
    </>
  );
}

export const CARD = 'rounded-xl border border-border/70 bg-card shadow-sm';

export default function ItemCard({
  item,
  onPick,
}: {
  item: Item;
  onPick: (action: 'edit' | 'publish' | 'delete') => void;
}) {
  const body: ReactNode =
    item.kind === 'quiz' ? <QuizBody quiz={item} /> : <ResourceBody resource={item} />;

  return (
    <div className={CARD}>
      <div className="flex items-center justify-between p-6">
        <h3 className="text-2xl font-semibold leading-none tracking-tight">{item.title}</h3>
        {item.kind === 'resource' && item.isPublished && (
          <CheckCircle2 className="h-5 w-5 text-success" />
        )}
      </div>
      <div className="p-6 pt-0">
        <p className="text-sm text-muted-foreground mb-2">Topic: {item.topic}</p>
        {body}
      </div>
      <div className="flex items-center gap-2 p-6 pt-0">
        <Button look="outline" className="flex-1" onClick={() => onPick('edit')}>
          <Edit className="h-4 w-4 mr-2" />
          Edit
        </Button>
        {item.kind === 'resource' && !item.isPublished && (
          <Button className="flex-1" onClick={() => onPick('publish')}>
            <FileText className="h-4 w-4 mr-2" />
            Publish
          </Button>
        )}
        <Button look="outline" className="flex-1" onClick={() => onPick('delete')}>
          <Trash2 className="h-4 w-4 mr-2" />
          Delete
        </Button>
      </div>
    </div>
  );
}
