/**
 * Keep every contact mutation scoped to the authenticated owner.
 * The route passes the authenticated user's Mongo identifier, never a
 * user identifier supplied by the request body.
 */
export function contactOwnerFilter(userId: string, contactId?: string) {
  return contactId ? { _id: contactId, userId } : { userId };
}
