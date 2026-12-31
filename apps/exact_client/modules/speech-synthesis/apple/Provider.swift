import AVFoundation
import ExactAppModules
import ExactModules

final class SpeechSynthesisModule: ExactModule {
  private let reader = SpeechReader()

  func speak(
    context: CallContext, args: LocalSpeechSynthesis_SpeakArgs
  ) async throws -> SpeechUtteranceInfo {
    try await reader.speak(args.text, uri: args.voice)
  }

  func speechSynthesisEnd(
    context: CallContext, args: LocalSpeechSynthesis_SpeechSynthesisEndArgs
  ) async throws -> SpeechSynthesisEnd {
    await reader.end(of: args.utterance)
  }

  func cancelSpeech(
    context: CallContext, args: LocalSpeechSynthesis_CancelSpeechArgs
  ) async throws {
    reader.stop()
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

  override func destroy() {
    reader.stop()
  }
}

@MainActor
private final class SpeechReader: NSObject, AVSpeechSynthesizerDelegate {
  private struct Reading {
    let id = UUID().uuidString
    let words: AVSpeechUtterance
    let hold: ExactAudioHold
  }

  // Made at the first Listen: this object exists from launch, when the app asks for the voices.
  private lazy var voice = AVSpeechSynthesizer()
  private var current: Reading?
  private var waiting: [CheckedContinuation<SpeechSynthesisEnd, Never>] = []
  /// The last text read to its end, for a caller that asks later.
  private var finished = ""
  private var request = 0

  func speak(_ text: String, uri: String) async throws -> SpeechUtteranceInfo {
    stop()
    let request = request
    // A stalled voice lookup must leave Stop and the next lookup free to run.
    let selected = await Task.detached(priority: .userInitiated) {
      AVSpeechSynthesisVoice(identifier: uri)
    }.value
    try Task.checkCancellation()
    guard request == self.request else { throw CancellationError() }
    guard let selected else {
      throw ModuleCallError.invalidArgument(field: "voice", detail: "Choose an installed voice.")
    }
    let words = AVSpeechUtterance(string: text)
    words.voice = selected
    // Plays in silent mode: the person pressed Listen and was told about headphones.
    let reading = Reading(words: words, hold: try ExactAudioHold(.voicePrompt))
    current = reading
    voice.delegate = self
    voice.speak(words)
    return SpeechUtteranceInfo(id: reading.id)
  }

  func end(of id: String) async -> SpeechSynthesisEnd {
    guard current?.id == id else {
      return SpeechSynthesisEnd(utterance: id, error: id == finished ? nil : "interrupted")
    }
    return await withCheckedContinuation { waiting.append($0) }
  }

  func stop() {
    request += 1
    guard current != nil else { return }
    voice.stopSpeaking(at: .immediate)
    finish(error: "interrupted")
    // An interruption can leave the synthesizer paused, and then the next text stays silent.
    if voice.isPaused { voice.continueSpeaking() }
  }

  private func finish(error: String?) {
    guard let reading = current else { return }
    current = nil
    reading.hold.end()
    if error == nil { finished = reading.id }
    let callers = waiting
    waiting = []
    for caller in callers {
      caller.resume(returning: SpeechSynthesisEnd(utterance: reading.id, error: error))
    }
  }

  private nonisolated func ended(_ words: AVSpeechUtterance, error: String? = nil) {
    // Only compared by identity. The capture keeps it alive, so its address cannot be reused.
    nonisolated(unsafe) let words = words
    DispatchQueue.main.async { [weak self] in
      guard let self, current?.words === words else { return }
      finish(error: error)
    }
  }

  nonisolated func speechSynthesizer(
    _ sender: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance
  ) {
    ended(utterance)
  }

  nonisolated func speechSynthesizer(
    _ sender: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance
  ) {
    ended(utterance, error: "interrupted")
  }
}
