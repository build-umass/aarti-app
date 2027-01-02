import type { Model } from 'mongoose';
import { QuizItem } from './models/QuizItem';
import { Resource } from './models/Resource';
import type { IContentVersion } from './models/ContentVersion';
import { ContentVersion } from './models/ContentVersion';
import { SCHEMA, contentHash, publicContent } from './content';

type Numbered = { id: number };

export async function create<T extends Numbered>(model: Model<T>, fields: Partial<T>) {
  // Validation runs before pre('save') hooks in Mongoose, so the id must be
  // assigned here rather than in a hook. The unique index still guards
  // against concurrent duplicates.
  const last = await model.findOne({}, 'id').sort({ id: -1 });
  return new model({ ...fields, id: last ? last.id + 1 : 1 }).save();
}

/** Changes the given fields and validates the whole item. Gives null when there is none with that id. */
export async function update<T extends Numbered>(model: Model<T>, { id }: Numbered, fields: Partial<T>) {
  const item = await model.findOne({ id });
  if (!item) return null;

  // Assigning undefined unsets a Mongoose path, which fails required-field
  // validation on partial updates; drop undefined entries first.
  const changes = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
  return Object.assign(item, changes).save();
}

/** The version of this content, in Unix seconds. It only grows, also when an item is deleted. */
async function contentVersion(hash: string, current: IContentVersion | null) {
  if (current?.hash === hash) return current.version;

  const version = Math.max(Math.floor(Date.now() / 1000), (current?.version ?? 0) + 1);
  if (current) {
    // Matching the record that was read lets only one of two requests set the next version.
    await ContentVersion.updateOne({ _id: 'content', hash: current.hash, version: current.version }, { hash, version });
  } else {
    await ContentVersion.updateOne({ _id: 'content' }, { $setOnInsert: { hash, version } }, { upsert: true });
  }
  const saved = await ContentVersion.findById('content');
  if (saved?.hash !== hash) throw new Error('The content changed during the request');
  return saved.version;
}

export async function getPublicContent() {
  // The saved version is read alongside the content, so an unchanged answer waits for one round trip.
  const [resources, quizItems, current] = await Promise.all([
    Resource.find({ isPublished: true }).sort({ id: 1 }),
    QuizItem.find().sort({ id: 1 }),
    ContentVersion.findById('content'),
  ]);
  const content = publicContent(resources, quizItems);
  return { schema: SCHEMA, version: await contentVersion(contentHash(content), current), ...content };
}
