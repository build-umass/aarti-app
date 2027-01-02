import cors from 'cors';
import type { NextFunction, Request, Response } from 'express';
import express from 'express';
import type { Model } from 'mongoose';
import multer from 'multer';
import { requireAdmin } from './auth';
import { getPublicContent } from './content';
import { QuizItem, Resource } from './models';
import { pdfText } from './pdf';
import type { Failure } from './refusal';
import { Refusal, refuseUnless } from './refusal';

type Json = string | number | boolean | null | Array<Json> | Fields;
type Fields = { [name: string]: Json | undefined };
type JsonRequest = Request<{ id: string }, unknown, Fields>;
type Numbered = { id: number };

/** One kind of item that the admin site edits. */
type Kind<T> = {
  path: string;
  model: Model<T>;
  /** Only these fields of a request reach the database. */
  fields: Array<string>;
  missing: Error;
  missingOnUpdate: Error;
};

const quizzes = {
  path: '/quiz',
  model: QuizItem,
  fields: ['topic', 'title', 'question', 'options', 'correctAnswer', 'feedback'],
  missing: new Refusal(404, 'No quiz item with that id found'),
  // Unlike the other routes, this one answers 500 for an unknown id.
  missingOnUpdate: new Error('No quiz item with that id found'),
};
const NO_RESOURCE = new Refusal(404, 'No resource with that id found');
const resources = {
  path: '/resource',
  model: Resource,
  fields: ['topic', 'title', 'content', 'isPublished'],
  missing: NO_RESOURCE,
  missingOnUpdate: NO_RESOURCE,
};

const byId = (req: { params: { id: string } }) => ({ id: Number.parseInt(req.params.id) });

const pick = (body: Fields, names: Array<string>): Fields =>
  Object.fromEntries(
    names.flatMap((name) => (body[name] === undefined ? [] : [[name, body[name]]]))
  );

/** A new item, with the next free id. It still has to be saved. */
async function numbered<T extends Numbered>(model: Model<T>, fields: Fields) {
  // Validation runs before pre('save') hooks in Mongoose, so the id must be
  // assigned here rather than in a hook. The unique index still guards
  // against concurrent duplicates.
  const last = await model.findOne({}, 'id').sort({ id: -1 });
  return new model({ ...fields, id: (last?.id ?? 0) + 1 });
}

/** The routes that quizzes and resources share. */
function editRoutes<T extends Numbered>({
  path,
  model,
  fields,
  missing,
  missingOnUpdate,
}: Kind<T>) {
  const router = express.Router();
  router.get(path, async (_req, res) => {
    res.json(await model.find().sort({ id: 1 }));
  });
  router.put(`${path}/:id`, async (req: JsonRequest, res) => {
    const changes = pick(req.body, fields);
    const item = await model.findOne(byId(req)).orFail(missingOnUpdate);
    // Saving the document, unlike an update query, validates the whole item.
    res.json(await item.set(changes).save());
  });
  router.delete(`${path}/:id`, async (req: JsonRequest, res) => {
    res.json(await model.findOneAndDelete(byId(req)).orFail(missing));
  });
  return router;
}

async function createResource(req: JsonRequest, res: Response) {
  const fields = pick(req.body, resources.fields);
  refuseUnless(fields.topic && fields.title, 400, 'topic and title are required');
  const resource = await numbered(Resource, fields);
  refuseUnless(!resource.validateSync(), 400, 'Validation failed');
  res.status(201).json(await resource.save());
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
}).single('pdf');

async function uploadResource(req: JsonRequest, res: Response) {
  const { topic, title } = req.body;
  refuseUnless(req.file, 400, 'A PDF file is required');
  refuseUnless(req.file.mimetype === 'application/pdf', 400, 'Only PDF files are accepted');
  refuseUnless(topic && title, 400, 'topic and title are required');

  const content = await pdfText(req.file.buffer);
  refuseUnless(
    content !== null,
    400,
    'This PDF could not be read. It may be damaged or locked with a password'
  );
  refuseUnless(content, 400, 'This PDF has no text, only pictures. Type the content in instead');

  const resource = await numbered(Resource, { topic, title, content });
  res.status(201).json(await resource.save());
}

/** Public and read-only. The app sends the version it has, and nothing about the person. */
async function sendContent(req: Request, res: Response) {
  const content = await getPublicContent();
  const tag = `"c${content.schema}-${content.version}"`;
  res.set({ ETag: tag, 'Cache-Control': 'public, max-age=300' });

  // A browser adds Cache-Control: no-cache to a request that names a tag itself,
  // and Express then never answers 304, so compare the tag here.
  if (req.get('If-None-Match')?.includes(tag)) res.status(304).end();
  else res.json(content);
}

/** Sends a refusal as it is. Logs any other error, and answers 500 without details. */
function answerError(error: Failure, req: Request, res: Response, next: NextFunction) {
  if (error.kind === 'refusal') {
    res.status(error.status).json({ error: error.message });
  } else if (error.status) {
    // Express's own, for a body or an address that it cannot read.
    next(error);
  } else {
    console.error(`Error in ${req.method} ${req.path}:`, error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export function createApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    console.log(`Aarti-backend incoming: ${req.method} ${req.url}`);
    next();
  });

  // The app's web build reads this from any origin.
  app.use('/content', cors());
  app.get('/content', sendContent);

  // Everything below, drafts included, is for the admin site alone.
  app.use(
    cors({ origin: process.env.ADMIN_ORIGIN ?? 'http://localhost:3000', credentials: true }),
    requireAdmin
  );

  app.use(editRoutes(quizzes), editRoutes(resources));
  app.post('/quiz', async (req: JsonRequest, res) => {
    const quizItem = await numbered(QuizItem, pick(req.body, quizzes.fields));
    res.status(201).json(await quizItem.save());
  });
  app.post('/resource', createResource);
  app.post('/resource/upload', upload, uploadResource);
  app.post('/resource/:id/publish', async (req, res) => {
    const resource = await Resource.findOne(byId(req)).orFail(NO_RESOURCE);
    res.json(await resource.set({ isPublished: true }).save());
  });

  app.use(answerError);
  return app;
}
