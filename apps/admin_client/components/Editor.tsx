import { useState, useTransition } from 'react';
import { Minus, Plus, Save, Upload, X } from 'lucide-react';
import { useToast } from '@/components/Toaster';
import { Button, Field, Input, LABEL, Select, Textarea } from '@/components/ui';
import { sendItem } from '@/lib/api';
import { KINDS } from '@/lib/content';
import type { Item, Quiz, Resource } from '@/lib/content';

function TopicField({
  topic,
  topics,
  onChange,
}: {
  topic: string;
  topics: Array<string>;
  onChange: (topic: string) => void;
}) {
  /** The topic being typed, or null while choosing one from the list. */
  const [newTopic, setNewTopic] = useState<string | null>(null);

  if (newTopic === null) {
    return (
      <Field id="topic" label="Topic">
        <div className="flex gap-2">
          <Select
            id="topic"
            value={topic}
            onChange={onChange}
            options={topics.map((value) => ({ value, label: value }))}
          />
          <Button look="outline" onClick={() => setNewTopic('')}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </Field>
    );
  }

  const add = () => {
    const added = newTopic.trim();
    if (!added || topics.includes(added)) return;
    onChange(added);
    setNewTopic(null);
  };

  return (
    <Field id="topic" label="Topic">
      <div className="flex gap-2">
        <Input
          id="topic"
          value={newTopic}
          onChange={(e) => setNewTopic(e.target.value)}
          placeholder="Enter new topic"
        />
        <Button onClick={add}>Add</Button>
        <Button look="outline" onClick={() => setNewTopic(null)}>
          <X className="h-4 w-4" />
        </Button>
      </div>
    </Field>
  );
}

function QuizFields({ quiz, onChange }: { quiz: Quiz; onChange: (quiz: Quiz) => void }) {
  const { options } = quiz;
  const setOptions = (next: Array<string>) => onChange({ ...quiz, options: next });

  return (
    <>
      <Field id="question" label="Question">
        <Textarea
          id="question"
          name="question"
          placeholder="Enter your question"
          value={quiz.question}
          onChange={(e) => onChange({ ...quiz, question: e.target.value })}
        />
      </Field>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className={LABEL}>Options</span>
          <Button onClick={() => setOptions([...options, ''])} look="outline" size="sm">
            <Plus className="h-4 w-4 mr-1" /> Add Option
          </Button>
        </div>
        {options.map((option, index) => (
          <div key={index} className="flex gap-2">
            <Input
              placeholder={`Option ${index + 1}`}
              value={option}
              onChange={(e) => setOptions(options.with(index, e.target.value))}
            />
            {options.length > 2 && (
              <Button
                look="outline"
                size="icon"
                onClick={() => setOptions(options.toSpliced(index, 1))}
              >
                <Minus className="h-4 w-4" />
              </Button>
            )}
          </div>
        ))}
      </div>

      <Field
        id="correctAnswer"
        label="Correct Answer"
        description="Select the correct answer from the options above"
      >
        <Select
          id="correctAnswer"
          aria-describedby="correctAnswer-description"
          value={quiz.correctAnswer}
          onChange={(correctAnswer) => onChange({ ...quiz, correctAnswer })}
          options={options
            .map((value, index) => ({ value, label: `Option ${index + 1}: ${value}` }))
            .filter(({ value }) => value.trim())}
          placeholder="Select correct answer"
        />
      </Field>

      <Field id="feedback" label="Feedback for Correct Answer">
        <Textarea
          id="feedback"
          name="feedback"
          placeholder="Provide encouraging feedback for correct answers"
          value={quiz.feedback}
          onChange={(e) => onChange({ ...quiz, feedback: e.target.value })}
        />
      </Field>
    </>
  );
}

function PdfUpload({
  resource: { topic, title },
  onUploaded,
}: {
  resource: Resource;
  onUploaded: (created: Item) => void;
}) {
  const notify = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, startUpload] = useTransition();

  const choose = (chosen: File | undefined) => {
    if (!chosen) return;
    if (chosen.type === 'application/pdf') setFile(chosen);
    else notify({ kind: 'error', message: 'Please select a PDF file' });
  };

  const upload = async () => {
    if (!file) return;
    const body = new FormData();
    body.append('pdf', file);
    body.append('topic', topic);
    body.append('title', title);
    const answer = await sendItem('resource', '/upload', { method: 'POST', body });
    if (answer.kind === 'failed') {
      notify({ kind: 'error', message: answer.reason || 'Failed to upload PDF' });
      return;
    }
    onUploaded(answer.value);
    setFile(null);
    notify({ kind: 'success', message: 'PDF uploaded and text extracted successfully' });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className={LABEL}>Upload PDF</span>
      </div>
      <div className="flex gap-2">
        <Input
          type="file"
          accept=".pdf"
          onChange={(e) => choose(e.target.files?.[0])}
          className="flex-1"
        />
        <Button
          onClick={() => startUpload(upload)}
          disabled={!file || isUploading || !topic || !title}
        >
          {isUploading ? (
            'Uploading...'
          ) : (
            <>
              <Upload className="h-4 w-4 mr-2" />
              Upload
            </>
          )}
        </Button>
      </div>
      {file && <p className="text-sm text-muted-foreground">Selected: {file.name}</p>}
    </div>
  );
}

/** The form inside the editor. Closing the editor forgets it, and the chosen file with it. */
export default function Editor({
  item,
  topics,
  onChange,
  onUploaded,
  onSubmit,
}: {
  item: Item;
  topics: Array<string>;
  onChange: (item: Item) => void;
  onUploaded: (created: Item) => void;
  onSubmit: () => void;
}) {
  const { label } = KINDS[item.kind];
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="space-y-4"
    >
      <TopicField
        topic={item.topic}
        topics={topics}
        onChange={(topic) => onChange({ ...item, topic })}
      />
      <Field id="title" label="Title">
        <Input
          id="title"
          name="title"
          placeholder={`${label} title`}
          value={item.title}
          onChange={(e) => onChange({ ...item, title: e.target.value })}
        />
      </Field>
      {item.kind === 'quiz' ? (
        <QuizFields quiz={item} onChange={onChange} />
      ) : (
        <>
          <PdfUpload resource={item} onUploaded={onUploaded} />
          <Field
            id="content"
            label="Content"
            description="You can edit the extracted text from PDF or enter content manually"
          >
            <Textarea
              id="content"
              aria-describedby="content-description"
              name="content"
              placeholder="Enter resource content or upload a PDF to extract text"
              className="min-h-[300px] font-mono"
              value={item.content}
              onChange={(e) => onChange({ ...item, content: e.target.value })}
            />
          </Field>
        </>
      )}
      <Button submit className="w-full">
        <Save className="h-4 w-4 mr-2" />
        {item.id === 0 ? `Create ${label}` : 'Save Changes'}
      </Button>
    </form>
  );
}
