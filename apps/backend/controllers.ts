import type { Request, Response } from 'express';
import multer from 'multer';
import * as services from './services';
import { pdfText } from './pdf';
import type { QuizItemInput } from './models/QuizItem';
import { QuizItem } from './models/QuizItem';
import type { ResourceInput } from './models/Resource';
import { Resource } from './models/Resource';

type Handler = (req: Request, res: Response) => Promise<void>;

/** Runs a handler. When it throws, logs what was being done and answers 500 without details. */
const guard = (task: string, handler: Handler): Handler => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    console.error(`Error ${task}:`, error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/** Answers with the one item that `find` gives, or 404 with the message `missing`. */
const one = (task: string, missing: string, find: (req: Request) => PromiseLike<unknown>) =>
  guard(task, async (req, res) => {
    const item = await find(req);
    if (item) res.json(item);
    else res.status(404).json({ error: missing });
  });

const byId = (req: Request) => ({ id: Number.parseInt(req.params.id as string) });

// Only these fields of a request reach the database.
function quizFields(req: Request): Omit<QuizItemInput, 'id'> {
  const { topic, title, question, options, correctAnswer, feedback } = req.body;
  return { topic, title, question, options, correctAnswer, feedback };
}

function resourceFields(req: Request): ResourceInput {
  const { topic, title, content, isPublished } = req.body;
  return { topic, title, content, isPublished };
}

const NO_QUIZ = 'No quiz item with that id found';
const NO_RESOURCE = 'No resource with that id found';

export const createQuizItem = guard('creating quiz item', async (req, res) => {
  res.status(201).json(await services.create(QuizItem, quizFields(req)));
});

export const updateQuizItem = guard('updating quiz item', async (req, res) => {
  const quizItem = await services.update(QuizItem, byId(req), quizFields(req));
  // Unlike the other routes, this one answers 500 for an unknown id.
  if (!quizItem) throw new Error(NO_QUIZ);
  res.json(quizItem);
});

export const deleteQuizItem = one('deleting quiz item', NO_QUIZ, (req) => QuizItem.findOneAndDelete(byId(req)));

export const getAllQuizItems = guard('getting all quiz items', async (_req, res) => {
  res.json(await QuizItem.find().sort({ id: 1 }));
});

export const getQuizItemsByTopic = guard('getting quiz items by topic', async (req, res) => {
  res.json(await QuizItem.find({ topic: req.params.topic as string }));
});

export const getQuizItemById = one('getting quiz item by id', 'No quiz item  with that id found', (req) =>
  QuizItem.findOne(byId(req))
);

export const createResource = guard('creating resource', async (req, res) => {
  const fields = resourceFields(req);
  if (!fields.topic || !fields.title) {
    res.status(400).json({ error: 'topic and title are required' });
    return;
  }

  try {
    res.status(201).json(await services.create(Resource, fields));
  } catch (error) {
    if ((error as { name?: string })?.name !== 'ValidationError') throw error;
    res.status(400).json({ error: 'Validation failed' });
  }
});

export const getAllResources = guard('getting all resources', async (_req, res) => {
  res.json(await Resource.find().sort({ id: 1 }));
});

export const getResourceById = one('getting resource by id', NO_RESOURCE, (req) => Resource.findOne(byId(req)));

export const getResourceByTitle = one('getting resource by title', 'No resource with that title found', (req) =>
  Resource.findOne({ title: req.params.title as string })
);

export const updateResource = one('updating resource', NO_RESOURCE, (req) =>
  services.update(Resource, byId(req), resourceFields(req))
);

export const deleteResource = one('deleting resource', NO_RESOURCE, (req) => Resource.findOneAndDelete(byId(req)));

export const publishResource = one('publishing resource', NO_RESOURCE, (req) =>
  services.update(Resource, byId(req), { isPublished: true })
);

export const resourceUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
}).single('pdf');

export const uploadResource = guard('uploading resource', async (req, res) => {
  const { topic, title } = req.body as { topic?: string; title?: string };
  const refuse = (error: string) => void res.status(400).json({ error });

  if (!req.file) return refuse('A PDF file is required');
  if (req.file.mimetype !== 'application/pdf') return refuse('Only PDF files are accepted');
  if (!topic || !title) return refuse('topic and title are required');

  const content = await pdfText(req.file.buffer);
  if (content === null) return refuse('This PDF could not be read. It may be damaged or locked with a password');
  if (!content) return refuse('This PDF has no text, only pictures. Type the content in instead');

  res.status(201).json(await services.create(Resource, { topic, title, content, isPublished: false }));
});

/** Public and read-only. The app sends the version it has, and nothing about the person. */
export const getContent = guard('getting the public content', async (req, res) => {
  const content = await services.getPublicContent();

  const tag = `"c${content.schema}-${content.version}"`;
  res.set('ETag', tag);
  res.set('Cache-Control', 'public, max-age=300');

  // A browser adds Cache-Control: no-cache to a request that names a tag itself,
  // and Express then never answers 304, so compare the tag here.
  const known = (req.get('If-None-Match') ?? '').split(',').map((value) => value.trim().replace(/^W\//, ''));
  if (known.includes(tag)) {
    res.status(304).end();
    return;
  }
  res.json(content);
});
