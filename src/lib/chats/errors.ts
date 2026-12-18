/** The conversation to save has nothing in it (HTTP 400). */
export class EmptyChatError extends Error {
  constructor(message = "There is nothing to save yet.") {
    super(message);
    this.name = "EmptyChatError";
  }
}

/** The conversation is too big to store even after the client trimmed it (HTTP 413). */
export class ChatTooLargeError extends Error {
  constructor(message = "This conversation is too long to save. Start a new chat to keep saving.") {
    super(message);
    this.name = "ChatTooLargeError";
  }
}

/** The history table is missing or unreachable: the app works without history (HTTP 503). */
export class ChatsUnavailableError extends Error {
  constructor(message = "Chat history isn't available right now.") {
    super(message);
    this.name = "ChatsUnavailableError";
  }
}
