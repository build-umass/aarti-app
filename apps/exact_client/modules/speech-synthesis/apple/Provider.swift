import AVFoundation
import ExactAppModules
import ExactModules

final class SpeechSynthesisModule: ExactModule {
  private enum State {
    case silent
    /// Looking up the voice for the speak request with this id.
    case starting(UInt64)
    /// Kept after its end, for a caller that asks later.
    case reading(Reading)
  }

  private var state = State.silent
  // Made at the first Listen: this object exists from launch, when the app asks for the voices.
  private lazy var voice = AVSpeechSynthesizer()

  func speak(
    context call: CallContext, args: LocalSpeechSynthesis_SpeakArgs
  ) async throws -> SpeechUtteranceInfo {
    stop()
    state = .starting(call.requestId)
    // A stalled voice lookup must leave Stop and the next lookup free to run.
    let selected = await Task.detached(priority: .userInitiated) {
      AVSpeechSynthesisVoice(identifier: args.voice)
    }.value
    try Task.checkCancellation()
    guard case .starting(call.requestId) = state else { throw CancellationError() }
    guard let selected else {
      throw ModuleCallError.invalidArgument(field: "voice", detail: "Choose an installed voice.")
    }
    let reading = try Reading(args.text, voice: selected)
    state = .reading(reading)
    voice.delegate = reading
    voice.speak(reading.words)
    return SpeechUtteranceInfo(id: reading.id)
  }

  func speechSynthesisEnd(
    context: CallContext, args: LocalSpeechSynthesis_SpeechSynthesisEndArgs
  ) async throws -> SpeechSynthesisEnd {
    guard case .reading(let reading) = state, reading.id == args.utterance else {
      return SpeechSynthesisEnd(utterance: args.utterance, error: "interrupted")
    }
    return SpeechSynthesisEnd(utterance: reading.id, error: await reading.error.value)
  }

  func cancelSpeech(
    context: CallContext, args: LocalSpeechSynthesis_CancelSpeechArgs
  ) async throws {
    stop()
  }

  func speechSynthesisVoices(context: CallContext) -> AsyncStream<[SpeechSynthesisVoice]> {
    AsyncStream(bufferingPolicy: .bufferingNewest(1)) { listener in
      listener.yield([])
      // Listing the voices is too slow for the main thread.
      let watch = Task.detached {
        let changes = NotificationCenter.default.notifications(
          named: AVSpeechSynthesizer.availableVoicesDidChangeNotification
        ).makeAsyncIterator()
        repeat {
          listener.yield(
            AVSpeechSynthesisVoice.speechVoices().map {
              SpeechSynthesisVoice(voiceURI: $0.identifier, lang: $0.language, localService: true)
            })
        } while await changes.next() != nil
      }
      listener.onTermination = { _ in watch.cancel() }
    }
  }

  private func stop() {
    if case .reading(let reading) = state {
      voice.stopSpeaking(at: .immediate)
      reading.end("interrupted")
      // An interruption can leave the synthesizer paused, and then the next text stays silent.
      if voice.isPaused { voice.continueSpeaking() }
    }
    state = .silent
  }

  override func destroy() {
    stop()
  }
}

/// One text being read. It hears only about its own words, so late news of an earlier text is lost.
private final class Reading: NSObject, AVSpeechSynthesizerDelegate, Sendable {
  let id = UUID().uuidString
  // Not changed once it is made, and then only compared by identity.
  nonisolated(unsafe) let words: AVSpeechUtterance
  /// Why the reading ended, or nil if it came to the end of the text.
  let error: Task<String?, Never>
  private let ending: AsyncStream<String?>.Continuation
  private let hold: ExactAudioHold

  init(_ text: String, voice: AVSpeechSynthesisVoice) throws {
    words = AVSpeechUtterance(string: text)
    words.voice = voice
    // Plays in silent mode: the person pressed Listen and was told about headphones.
    hold = try ExactAudioHold(.voicePrompt)
    let (endings, ending) = AsyncStream<String?>.makeStream()
    self.ending = ending
    error = Task {
      for await error in endings { return error }
      return "interrupted"
    }
  }

  /// Only the first end counts.
  func end(_ error: String?) {
    hold.end()
    ending.yield(error)
    ending.finish()
  }

  func speechSynthesizer(_: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
    if utterance === words { end(nil) }
  }

  func speechSynthesizer(_: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
    if utterance === words { end("interrupted") }
  }
}
