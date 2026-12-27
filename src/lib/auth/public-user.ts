// 🔐 Converts a Mongoose user document into a plain object that is safe to
//    return from API routes: the password hash is always removed.
export type UserDocLike = { toObject(): Record<string, unknown> };

export function toPublicUser(doc: UserDocLike): Record<string, unknown> {
  const data = doc.toObject();
  Reflect.deleteProperty(data, "password");
  return data;
}
