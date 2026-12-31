import mongoose, { Schema } from 'mongoose';

export interface IContentVersion {
  _id: string;
  hash: string;
  version: number;
}

// One record, "content". A deletion leaves no newer date on any quiz or resource,
// so the version cannot be read from them.
const contentVersionSchema = new Schema<IContentVersion>({
  _id: { type: String, required: true },
  hash: { type: String, required: true },
  version: { type: Number, required: true },
});

export const ContentVersion = mongoose.model<IContentVersion>('ContentVersion', contentVersionSchema);
