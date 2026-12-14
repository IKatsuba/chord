/// The agent's replies and thoughts, as chunks run on into one block until a
/// new message, another kind or another turn starts the next.
library;

import '../../acp/schema.dart' as acp;
import 'entries.dart';
import 'text_run.dart';
import 'types.dart';

/// A chunk's words: a text block's, and nothing of an image or a link.
String textOf(acp.ContentBlock content) =>
    content.type == 'text' ? content.text! : '';

/// [text] with an `[Image #n]` for each of [images] it does not show yet,
/// after it, as a prompt with images is drawn. Existing placeholders count
/// as images already shown, including repeated ids.
String withImages(String text, num images) {
  final shown = RegExp(r'\[Image #\d+\]').allMatches(text).length;
  final missing = (images - shown).truncate();
  return [
    if (text.isNotEmpty) text,
    for (var i = 0; i < missing; i++) '[Image #${shown + i + 1}]',
  ].join(' ');
}

/// What one block of a prompt adds to it, as a recorded prompt's blocks
/// are read back: words, a resource's URI, `[audio]`, or an image; nothing
/// for a block of another kind.
({String text, int images}) _promptPart(acp.ContentBlock block) {
  final json = block.toJson();
  return switch (block.type) {
    'text' => (text: block.text!, images: 0),
    'resource' => switch (json['resource']) {
      {'uri': final String uri} => (text: uri, images: 0),
      _ => (text: '', images: 0),
    },
    'audio' => (text: '[audio]', images: 0),
    'image' => (text: '', images: 1),
    _ => (text: '', images: 0),
  };
}

/// [state] with a chunk of a prompt sent from elsewhere: run on into the
/// prompt before it when that one is the same message, else a new prompt,
/// drawn as a typed one is, its images included.
Transcript remotePrompt(
  Transcript state,
  String turnId,
  acp.ContentBlock content,
  String? messageId,
) {
  final part = _promptPart(content);
  if (part.text.isEmpty && part.images == 0) return state;
  final last = state.entries.lastOrNull;
  final before =
      last is UserEntry &&
          messageId != null &&
          last.messageId == messageId &&
          last.turnId == turnId
      ? last.heard
      : null;
  final heard = before == null
      ? part
      : (text: before.text + part.text, images: before.images + part.images);
  final entry = UserEntry(
    turnId,
    withImages(heard.text, heard.images),
    messageId: messageId,
    heard: heard,
  );
  return state.withEntries(
    before == null
        ? appended(state.entries, [entry])
        : lastReplaced(state.entries, entry),
  );
}

/// [state] with [content] run on into the last block of its kind, or as a
/// new block; [thought] picks a thought over a reply.
Transcript appendText(
  Transcript state,
  String turnId, {
  required bool thought,
  required acp.ContentBlock content,
  required String? messageId,
}) {
  final text = textOf(content);

  if (text.isEmpty) {
    return state;
  }

  final last = state.entries.lastOrNull;
  final continues =
      last is ChunkEntry &&
      (last is ThoughtEntry) == thought &&
      last.turnId == turnId &&
      !(last is AssistantEntry && last.planId != null) &&
      (last.messageId == null ||
          messageId == null ||
          last.messageId == messageId);

  if (continues) {
    final grown = last.text.plus(text);

    return state.withEntries(
      lastReplaced(
        state.entries,
        thought
            ? ThoughtEntry(turnId, grown, messageId: last.messageId)
            : AssistantEntry(turnId, grown, messageId: last.messageId),
      ),
    );
  }

  final started = TextRun.empty.plus(text);

  return state.withEntries(
    appended(state.entries, [
      thought
          ? ThoughtEntry(turnId, started, messageId: messageId)
          : AssistantEntry(turnId, started, messageId: messageId),
    ]),
  );
}
