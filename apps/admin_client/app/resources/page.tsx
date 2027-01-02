'use client';

import { useState } from 'react';
import { BookOpen, CheckCircle2, FileText, Upload } from 'lucide-react';
import ConfirmDialog from '@/components/ConfirmDialog';
import ContentPage from '@/components/ContentPage';
import { Button } from '@/components/ui/button';
import { CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useContent } from '@/hooks/use-content';
import type { Content } from '@/hooks/use-content';
import { toastError, toastSuccess } from '@/hooks/use-toast';
import { callApi, Refusal } from '@/lib/api';
import type { Resource } from '../../../../types';

type ResourceDraft = Omit<Resource, 'id'>;

const BLANK: ResourceDraft = { topic: '', title: '', content: '', isPublished: false };

/** Lives inside the editor, so closing the editor also forgets the chosen file. */
function PdfUpload({ content }: { content: Content<ResourceDraft> }) {
  const { topic, title } = content.draft;
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const selectFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    if (!selected) return;
    if (selected.type !== 'application/pdf') {
      toastError('Please select a PDF file');
      return;
    }
    setFile(selected);
  };

  const upload = async () => {
    if (!file) return;
    try {
      setUploading(true);
      const body = new FormData();
      body.append('pdf', file);
      body.append('topic', topic);
      body.append('title', title);
      const response = await callApi('/resource/upload', 'Failed to upload PDF', {
        method: 'POST',
        body,
      });
      const created: Resource = await response.json();

      // The upload already stored a resource, so the form now edits that one.
      content.setItems((previous) => [...previous, created]);
      content.setEditing(created);
      content.change({ content: created.content, isPublished: created.isPublished });
      setFile(null);
      toastSuccess('PDF uploaded and text extracted successfully');
    } catch (error) {
      console.error('Error uploading PDF:', error);
      toastError(error instanceof Refusal ? error.message : 'Failed to upload PDF');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label>Upload PDF</Label>
      </div>
      <div className="flex gap-2">
        <Input type="file" accept=".pdf" onChange={selectFile} className="flex-1" />
        <Button
          type="button"
          onClick={upload}
          disabled={!file || uploading || !topic || !title}
        >
          {uploading ? (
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

export default function ResourcesPage() {
  const content = useContent<ResourceDraft>({
    noun: 'resource',
    plural: 'resources',
    blank: BLANK,
    toDraft: (resource) => ({
      topic: resource.topic,
      title: resource.title,
      content: resource.content,
      isPublished: resource.isPublished,
    }),
  });
  const { draft, change, setItems } = content;
  const [toPublish, setToPublish] = useState<Resource | null>(null);

  const publish = async () => {
    if (!toPublish) return;
    try {
      await callApi(`/resource/${toPublish.id}/publish`, 'Failed to publish resource', {
        method: 'POST',
      });
      setItems((previous) =>
        previous.map((item) => (item.id === toPublish.id ? { ...item, isPublished: true } : item))
      );
      toastSuccess('Resource published to quizzes successfully');
      setToPublish(null);
    } catch (error) {
      console.error('Error publishing resource:', error);
      toastError('Failed to publish resource');
    }
  };

  const fields = (
    <>
      <PdfUpload content={content} />
      <Field
        label="Content"
        description="You can edit the extracted text from PDF or enter content manually"
      >
        {(control) => (
          <Textarea
            {...control}
            name="content"
            placeholder="Enter resource content or upload a PDF to extract text"
            className="min-h-[300px] font-mono text-sm"
            value={draft.content}
            onChange={(e) => change({ content: e.target.value })}
          />
        )}
      </Field>
    </>
  );

  return (
    <>
      <ContentPage
        content={content}
        heading="Resources"
        intro="Supporting material learners read alongside their quizzes."
        createLabel="Add Resource"
        editorTitle="Add New Resource"
        editorIntro="Upload a PDF file or manually enter resource content"
        editorWidth="max-w-4xl"
        emptyIcon={BookOpen}
        fields={fields}
        cardHeader={(resource) => (
          <div className="flex items-center justify-between">
            <CardTitle>{resource.title}</CardTitle>
            {resource.isPublished && <CheckCircle2 className="h-5 w-5 text-success" />}
          </div>
        )}
        cardBody={(resource) => (
          <>
            <details className="mt-4 text-sm">
              <summary className="font-medium cursor-pointer">View Content</summary>
              <div className="mt-2 p-2 bg-secondary rounded-md max-h-[200px] overflow-y-auto">
                <p className="whitespace-pre-wrap text-xs">
                  {resource.content.slice(0, 500)}
                  {resource.content.length > 500 ? '...' : ''}
                </p>
              </div>
            </details>
            {resource.isPublished && (
              <p className="text-xs text-success mt-2">Published to quizzes</p>
            )}
          </>
        )}
        cardAction={(resource) =>
          !resource.isPublished && (
            <Button className="flex-1" onClick={() => setToPublish(resource)}>
              <FileText className="h-4 w-4 mr-2" />
              Publish
            </Button>
          )
        }
      />

      <ConfirmDialog
        open={toPublish !== null}
        title="Publish to Quizzes"
        action="Publish"
        icon={FileText}
        onConfirm={publish}
        onCancel={() => setToPublish(null)}
      >
        Are you sure you want to publish the resource &quot;{toPublish?.title}&quot; to the quizzes
        section? This will create a quiz item from this resource.
      </ConfirmDialog>
    </>
  );
}
