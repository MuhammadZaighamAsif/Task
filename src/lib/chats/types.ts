/** A saved conversation as listed in the history. */
export type ChatThreadSummary = {
  id: string;
  title: string;
  updatedAt: string;
  messageCount: number;
};

/**
 * A saved conversation with its messages. The messages are opaque here: the
 * assistant owns their shape and the client reads them with `parseStoredMessages`.
 */
export type ChatThread = ChatThreadSummary & {
  datasetId: string | null;
  messages: unknown[];
};
