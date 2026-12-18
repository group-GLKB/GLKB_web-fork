/* What a Regenerate or an Edit rewinds on the server before it asks the turn again.

   `POST /rewind` deletes the turn it is pointed at and every turn after it (`rewind_to_pair`),
   and the client then drops the same turns from the screen. The two have to name the SAME turn.
   They did not always (prod report 2026-12-15):
   - the id was looked up on the message and, failing that, on the message before it — for an
     Edit (pointed at a question) that is the previous turn's answer, so the server deleted the
     previous exchange while the screen kept it;
   - only `invocationId` was used, which only the `Saved` frame sets: a stopped or failed turn
     had none, and "Unable to regenerate" was all the reader got;
   - a refetched server list replaced the screen and was then indexed with the screen's index.

   A turn is its question and the answer right after it; nothing else is looked at. Its address
   is, in order: the row id of either message (the backend's preferred `message_id`; the
   question's from a reload, the answer's from `Saved`), else either message's invocation id
   (the backend's legacy key). A turn with neither is looked up in the server's copy by its
   place and its words (`serverTurnTarget`). */

const rowId = (value) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

/** The index of the question of the turn `index` belongs to, or -1. */
export const turnQuestionIndex = (messages, index) => {
    if (!Array.isArray(messages)) return -1;
    const at = messages[index];
    if (at?.role === 'user') return index;
    if (at?.role === 'assistant' && messages[index - 1]?.role === 'user') return index - 1;
    return -1;
};

/** `{ messageId }` / `{ invocationId }` for the turn whose question is at `questionIndex`, or null. */
export const localTurnTarget = (messages, questionIndex) => {
    const question = messages?.[questionIndex];
    if (question?.role !== 'user') return null;
    const answer = messages[questionIndex + 1]?.role === 'assistant' ? messages[questionIndex + 1] : null;
    const messageId = rowId(question.id) ?? rowId(answer?.messageId) ?? rowId(answer?.id);
    if (messageId) return { messageId };
    const invocationId = question.invocationId || answer?.invocationId || null;
    if (invocationId) return { invocationId };
    return null;
};

const sameWords = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();

/**
 * The same turn in the server's copy of the conversation (`serverMessages`, as
 * `fetchConversationDetail` returns them), for a turn the screen has no address for.
 *
 * `{ messageId }` when found; `{ unsaved: true }` when the server holds no such turn — it never
 * reached the server (refused, or lost before the backend saved the question), so there is
 * nothing to rewind; `{ ambiguous: true }` when it cannot be told which turn it is, and nothing
 * may be deleted.
 */
export const serverTurnTarget = (serverMessages, messages, questionIndex) => {
    const question = messages?.[questionIndex];
    if (question?.role !== 'user' || !Array.isArray(serverMessages)) return { ambiguous: true };
    const ordinal = messages.slice(0, questionIndex).filter((m) => m?.role === 'user').length;
    const serverQuestions = serverMessages.filter((m) => m?.role === 'user');
    const atPlace = serverQuestions[ordinal];
    if (atPlace && sameWords(atPlace.content, question.content) && rowId(atPlace.id)) {
        return { messageId: rowId(atPlace.id) };
    }
    const sameText = serverQuestions.filter((m) => sameWords(m.content, question.content));
    if (sameText.length === 1 && rowId(sameText[0].id)) {
        // Only one question like it; earlier turns that never reached the server moved it.
        return { messageId: rowId(sameText[0].id) };
    }
    if (sameText.length === 0 && serverQuestions.length <= ordinal) return { unsaved: true };
    return { ambiguous: true };
};
