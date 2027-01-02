import type { InferSchemaType } from 'mongoose';
import { Schema, model } from 'mongoose';

const title = { type: String, required: true, trim: true } as const;
const id = { type: Number, required: true, unique: true } as const;
const text = { type: String, required: true } as const;

const quizItemSchema = new Schema(
  {
    id,
    topic: title,
    title,
    question: text,
    options: {
      type: [String],
      required: true,
      validate: [
        (options: Array<string>) => options.length > 0,
        'Quiz item must have at least one option',
      ],
    },
    correctAnswer: {
      ...text,
      validate: {
        validator(this: { options: Array<string> }, answer: string) {
          return this.options.includes(answer);
        },
        message: 'Correct answer must be one of the provided options',
      },
    },
    feedback: text,
  },
  { timestamps: true }
);

const resourceSchema = new Schema(
  {
    id,
    topic: title,
    title,
    content: { type: String, default: '' },
    isPublished: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// One record, "content". A deletion leaves no newer date on any quiz or resource,
// so the version cannot be read from them.
const contentVersionSchema = new Schema({
  _id: text,
  hash: text,
  version: { type: Number, required: true },
});

export type StoredQuiz = InferSchemaType<typeof quizItemSchema>;
// The database may hold null here, because content is not a required field.
export type StoredResource = Omit<InferSchemaType<typeof resourceSchema>, 'content'> & {
  content: string | null;
};
export type StoredVersion = InferSchemaType<typeof contentVersionSchema>;

export const QuizItem = model('QuizItem', quizItemSchema);
export const Resource = model('Resource', resourceSchema);
export const ContentVersion = model('ContentVersion', contentVersionSchema);
