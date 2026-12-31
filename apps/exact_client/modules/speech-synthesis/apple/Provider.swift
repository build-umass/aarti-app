import AVFoundation
import ExactAppModules
import ExactModules
import Foundation

#if os(macOS)
  import AppKit
#endif

final class SpeechSynthesisModule: ExactModule {
  private let reader = SpeechReader()

  func speak(
    context: CallContext, args: LocalSpeechSynthesis_SpeakArgs
  ) async throws -> SpeechUtteranceInfo {
    #if os(macOS)
      if args.audioSession != nil {
        throw ModuleCallError.invalidArgument(
          field: "audioSession", detail: "Omit audioSession outside iOS.")
      }
    #endif
    return try await reader.speak(
      args.text, lang: args.lang, rate: args.rate, queue: args.queue == true, uri: args.voice ?? "",
      audioSession: args.audioSession)
  }

  func enqueueSpeech(
    context: CallContext, args: LocalSpeechSynthesis_EnqueueSpeechArgs
  ) async throws -> SpeechUtteranceInfo {
    try await reader.speak(args.text, lang: args.lang, queue: true, uri: args.voice ?? "")
  }

  func pauseSpeech(context: CallContext, args: LocalSpeechSynthesis_PauseSpeechArgs) async throws
    -> Bool
  {
    reader.control(args.id, pause: true)
  }

  func resumeSpeech(context: CallContext, args: LocalSpeechSynthesis_ResumeSpeechArgs) async throws
    -> Bool
  {
    reader.control(args.id, pause: false)
  }

  func speechSynthesisEnd(
    context: CallContext, args: LocalSpeechSynthesis_SpeechSynthesisEndArgs
  ) async throws -> SpeechSynthesisEnd {
    try await reader.end(of: args.utterance)
  }

  func cancelSpeech(context: CallContext, args: LocalSpeechSynthesis_CancelSpeechArgs) async throws
  {
    reader.stop(id: args.id)
  }

  func speechSynthesisState(context: CallContext) -> AsyncStream<SpeechSynthesisState> {
    reader.states()
  }

  func speechSynthesisVoices(context: CallContext) -> AsyncStream<[SpeechSynthesisVoice]> {
    reader.voices()
  }

  #if os(iOS)
    private var monitor: SpeechAudioMonitor?

    func speechSynthesisAudioStatus(context: CallContext) -> AsyncStream<SpeechSynthesisAudioStatus>
    {
      let audio = monitor ?? SpeechAudioMonitor()
      monitor = audio
      return audio.statuses()
    }
  #endif

  override func destroy() {
    #if os(iOS)
      monitor?.close()
      monitor = nil
    #endif
    reader.close()
  }
}

#if os(iOS)
  @MainActor
  private final class SpeechAudioMonitor {
    private let session = AVAudioSession.sharedInstance()
    private var volume: NSKeyValueObservation?
    private var observers = [NSObjectProtocol]()
    private var listeners = [UUID: AsyncStream<SpeechSynthesisAudioStatus>.Continuation]()
    private var last: SpeechSynthesisAudioStatus?

    func statuses() -> AsyncStream<SpeechSynthesisAudioStatus> {
      let key = UUID()
      return AsyncStream(bufferingPolicy: .bufferingNewest(1)) { listener in
        if listeners.isEmpty {
          volume = session.observe(\.outputVolume) { [weak self] _, _ in
            Task { @MainActor in self?.refresh() }
          }
          for name in [
            AVAudioSession.routeChangeNotification,
            AVAudioSession.silenceSecondaryAudioHintNotification,
            SpeechReader.activation,
          ] {
            observers.append(
              NotificationCenter.default.addObserver(
                forName: name, object: nil, queue: nil
              ) { [weak self] _ in
                Task { @MainActor in self?.refresh() }
              })
          }
        }
        listener.yield(refresh())
        listeners[key] = listener
        listener.onTermination = { [weak self] _ in
          Task { @MainActor in
            self?.listeners[key] = nil
            if self?.listeners.isEmpty == true { self?.close() }
          }
        }
      }
    }

    @discardableResult
    private func refresh() -> SpeechSynthesisAudioStatus {
      let status = SpeechSynthesisAudioStatus(
        outputVolumeZero: session.outputVolume == 0,
        secondaryAudioShouldBeSilencedHint: session.secondaryAudioShouldBeSilencedHint)
      if status != last {
        last = status
        for listener in listeners.values { listener.yield(status) }
      }
      return status
    }

    func close() {
      volume = nil
      for observer in observers { NotificationCenter.default.removeObserver(observer) }
      observers.removeAll()
      for listener in listeners.values { listener.finish() }
      listeners.removeAll()
    }
  }
#endif

@MainActor
final class SpeechReader: NSObject, AVSpeechSynthesizerDelegate {
  private let voice = AVSpeechSynthesizer()
  private final class Request {
    let id = UUID().uuidString
    let words: AVSpeechUtterance
    let audioSession: SpeechAudioSession?
    #if os(iOS)
      var hold: ExactAudioHold?
    #endif
    var sent = false
    var selected: AVSpeechSynthesisVoice?
    var began = false
    var cancellation: String { began ? "interrupted" : "canceled" }
    var waiting = [CheckedContinuation<SpeechSynthesisEnd, Never>]()

    init(_ text: String, rate: Double?, audioSession: SpeechAudioSession?) {
      self.audioSession = audioSession
      words = AVSpeechUtterance(string: text)
      if let rate { words.rate = appleRate(rate) }
    }
  }

  private typealias Reply = CheckedContinuation<SpeechUtteranceInfo, Error>
  private var loading: [(request: Request, reply: Reply, replace: Bool)] = []
  private var submitted = [Request]()
  /// How the last utterances ended, for a caller that asks later.
  private var ends = [SpeechSynthesisEnd]()
  private var readers = [UUID: AsyncStream<SpeechSynthesisState>.Continuation]()
  private var state = SpeechSynthesisState(
    utterance: "", charIndex: 0, charLength: 0, paused: false)
  {
    didSet {
      guard state != oldValue else { return }
      for reader in readers.values { reader.yield(state) }
    }
  }

  private var listeners = [UUID: AsyncStream<[SpeechSynthesisVoice]>.Continuation]()
  private var observer: NSObjectProtocol?
  private var lookup: Task<Void, Never>?

  static var activation: Notification.Name {
    #if os(macOS)
      NSApplication.didBecomeActiveNotification
    #else
      Notification.Name("UIApplicationDidBecomeActiveNotification")
    #endif
  }

  func voices() -> AsyncStream<[SpeechSynthesisVoice]> {
    let key = UUID()
    return AsyncStream(bufferingPolicy: .bufferingNewest(1)) { listener in
      listeners[key] = listener
      listener.yield([])
      listener.onTermination = { [weak self] _ in
        Task { @MainActor in
          self?.listeners[key] = nil
          if self?.listeners.isEmpty == true { self?.stopListening() }
        }
      }
      if observer == nil {
        let change: Notification.Name
        if #available(iOS 17, macOS 14, *) {
          change = AVSpeechSynthesizer.availableVoicesDidChangeNotification
        } else {
          change = Self.activation
        }
        observer = NotificationCenter.default.addObserver(
          forName: change, object: nil, queue: nil
        ) { [weak self] _ in
          Task { @MainActor in self?.refresh() }
        }
      }
      refresh()
    }
  }

  private func refresh() {
    guard !listeners.isEmpty else { return }
    lookup?.cancel()
    lookup = Task { [weak self] in
      let list = await Task.detached {
        let preferred = AVSpeechSynthesisVoice(language: nil)?.identifier
        return AVSpeechSynthesisVoice.speechVoices().map { v in
          SpeechSynthesisVoice(
            voiceURI: v.identifier, name: v.name, lang: v.language,
            quality: v.quality == .premium
              ? "premium" : v.quality == .enhanced ? "enhanced" : "default",
            localService: true, default: v.identifier == preferred)
        }
      }.value
      guard !Task.isCancelled, let self else { return }
      for listener in listeners.values { listener.yield(list) }
    }
  }

  private func stopListening() {
    if let observer { NotificationCenter.default.removeObserver(observer) }
    observer = nil
    lookup?.cancel()
    lookup = nil
  }

  func states() -> AsyncStream<SpeechSynthesisState> {
    let key = UUID()
    return AsyncStream(bufferingPolicy: .bufferingNewest(1)) { reader in
      readers[key] = reader
      reader.yield(state)
      reader.onTermination = { [weak self] _ in
        Task { @MainActor in self?.readers[key] = nil }
      }
    }
  }

  func speak(
    _ text: String, lang: String, rate: Double? = nil, queue: Bool = false, uri: String = "",
    audioSession: SpeechAudioSession? = nil
  ) async throws
    -> SpeechUtteranceInfo
  {
    guard !text.isEmpty, !lang.isEmpty else {
      throw ModuleCallError.declaredRefusal(reason: "Supply text and an installed voice language.")
    }
    guard (0.1...10).contains(rate ?? 1) else {
      throw ModuleCallError.declaredRefusal(reason: "Choose a rate from 0.1 to 10.")
    }
    try Task.checkCancellation()
    if !queue { cancelLookups() }
    let request = Request(text, rate: rate, audioSession: audioSession)
    let id = request.id
    // A stalled voice lookup must leave Stop and the next lookup free to run.
    return try await withTaskCancellationHandler {
      try await withCheckedThrowingContinuation { reply in
        loading.append((request, reply, !queue))
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
          let selected =
            uri.isEmpty
            ? AVSpeechSynthesisVoice(language: lang) : AVSpeechSynthesisVoice(identifier: uri)
          DispatchQueue.main.async { [weak self] in
            if selected == nil && !uri.isEmpty {
              self?.discard(
                id,
                error: ModuleCallError.invalidArgument(
                  field: "voice", detail: "Choose an installed voice."))
            } else {
              self?.resolved(id, selected)
            }
          }
        }
      }
    } onCancel: {
      Task { @MainActor [weak self] in
        self?.discard(id, error: CancellationError())
      }
    }
  }

  private func resolved(_ id: String, _ selected: AVSpeechSynthesisVoice?) {
    guard let selected else {
      discard(
        id, error: ModuleCallError.declaredRefusal(reason: "Install a voice for this language."))
      return
    }
    guard let item = loading.first(where: { $0.request.id == id }) else { return }
    item.request.selected = selected
    submitReady()
  }

  private func discard(_ id: String, error: Error) {
    guard let index = loading.firstIndex(where: { $0.request.id == id }) else { return }
    loading.remove(at: index).reply.resume(throwing: error)
    submitReady()
  }

  // Voice lookups may finish out of order. Give the synthesizer the original order.
  private func submitReady() {
    while let (request, reply, replace) = loading.first, let selected = request.selected {
      request.words.voice = selected
      loading.removeFirst()
      // AVSpeechSynthesizer can start the next utterance before we get didFinish.
      // Keep a change of session here until the preceding utterance gives up its hold.
      let ready = submitted.last.map { $0.sent && $0.audioSession == request.audioSession } ?? true
      do {
        if replace || ready { try start(request, replacing: replace) }
        submitted.append(request)
        reply.resume(returning: SpeechUtteranceInfo(id: request.id))
      } catch {
        reply.resume(throwing: error)
      }
    }
    clearIfIdle()
  }

  private func start(_ request: Request, replacing: Bool = false) throws {
    #if os(iOS)
      if let policy = request.audioSession {
        // Only a conflicting hold of our own requires stopping before acquisition.
        if replacing, let current = submitted.first?.audioSession, current != policy {
          stopSubmitted()
        }
        request.hold = try ExactAudioHold(policy == .ambient ? .ambient : .voicePrompt)
      }
    #endif
    if replacing { stopSubmitted() }
    request.sent = true
    voice.delegate = self
    voice.speak(request.words)
  }

  func end(of id: String) async throws -> SpeechSynthesisEnd {
    if let end = ends.first(where: { $0.utterance == id }) { return end }
    guard let request = submitted.first(where: { $0.id == id }) else {
      throw ModuleCallError.declaredRefusal(reason: "Pass the ID of one of the last utterances.")
    }
    return await withCheckedContinuation { request.waiting.append($0) }
  }

  private func isCurrent(_ id: String) -> Bool {
    state.utterance == id && submitted.first?.id == id
  }

  func control(_ id: String, pause: Bool) -> Bool {
    guard isCurrent(id) else { return false }
    return pause ? voice.pauseSpeaking(at: .immediate) : voice.continueSpeaking()
  }

  func stop(id: String? = nil) {
    if let id {
      let active = submitted.first { $0.id == state.utterance }
      let head = active ?? submitted.first { !$0.began }
      guard head?.id == id else { return }
    }
    cancelLookups()
    stopSubmitted()
    clearIfIdle()
  }

  private func cancelLookups() {
    for item in loading { item.reply.resume(throwing: CancellationError()) }
    loading.removeAll()
  }

  private func stopSubmitted() {
    if !submitted.isEmpty {
      let stopped = submitted
      submitted.removeAll()
      voice.stopSpeaking(at: .immediate)
      for request in stopped { settle(request, request.cancellation) }
      if voice.isPaused { _ = voice.continueSpeaking() }
      state = SpeechSynthesisState(utterance: "", charIndex: 0, charLength: 0, paused: false)
    }
  }

  func close() {
    stopListening()
    for listener in listeners.values { listener.finish() }
    listeners.removeAll()
    voice.delegate = nil
    stop()
    for reader in readers.values { reader.finish() }
    readers.removeAll()
  }

  private func clearIfIdle() {
    if submitted.isEmpty && loading.isEmpty {
      state = SpeechSynthesisState(utterance: "", charIndex: 0, charLength: 0, paused: false)
    }
  }

  private func finish(_ request: Request, _ error: String? = nil) {
    submitted.removeAll { $0 === request }
    settle(request, error)
    while let next = submitted.first, !next.sent {
      do {
        try start(next)
      } catch {
        submitted.removeFirst()
        if case ModuleCallError.busy = error {
          settle(next, "audio-busy")
        } else {
          settle(next, "audio-hardware")
        }
      }
    }
    clearIfIdle()
  }

  private func settle(_ request: Request, _ error: String?) {
    #if os(iOS)
      request.hold?.end()
    #endif
    let end = SpeechSynthesisEnd(utterance: request.id, error: error)
    ends = ends.suffix(31) + [end]
    for caller in request.waiting { caller.resume(returning: end) }
  }

  private func mark(_ range: NSRange, _ request: Request) {
    guard !state.paused, state.utterance == request.id else { return }
    let text = request.words.speechString as NSString
    guard range.location >= 0, range.length > 0, range.location <= text.length,
      range.length <= text.length - range.location,
      !UTF16.isTrailSurrogate(text.character(at: range.location)),
      NSMaxRange(range) == text.length
        || !UTF16.isTrailSurrogate(text.character(at: NSMaxRange(range)))
    else { return }
    state = SpeechSynthesisState(
      utterance: state.utterance, charIndex: Double(range.location),
      charLength: Double(range.length), paused: false)
  }

  // Compare identity only. Retain the object until delivery so its address cannot be reused.
  private struct Identity: @unchecked Sendable {
    let utterance: AVSpeechUtterance
  }

  private nonisolated func deliver(
    _ word: AVSpeechUtterance,
    _ change: @escaping @MainActor @Sendable (SpeechReader, Request) -> Void
  ) {
    let key = Identity(utterance: word)
    DispatchQueue.main.async { [weak self] in
      guard let self, let request = submitted.first(where: { $0.words === key.utterance }) else {
        return
      }
      change(self, request)
    }
  }

  nonisolated func speechSynthesizer(
    _ sender: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance
  ) {
    deliver(utterance) { reader, request in
      guard !request.began else { return }
      request.began = true
      reader.state = SpeechSynthesisState(
        utterance: request.id, charIndex: 0, charLength: 0, paused: false)
    }
  }

  nonisolated func speechSynthesizer(
    _ sender: AVSpeechSynthesizer, willSpeakRangeOfSpeechString range: NSRange,
    utterance: AVSpeechUtterance
  ) {
    deliver(utterance) { $0.mark(range, $1) }
  }

  private nonisolated func report(_ utterance: AVSpeechUtterance, paused: Bool) {
    deliver(utterance) { reader, request in
      let mark = reader.state
      guard mark.utterance == request.id else { return }
      reader.state = SpeechSynthesisState(
        utterance: request.id, charIndex: mark.charIndex, charLength: mark.charLength,
        paused: paused)
    }
  }

  nonisolated func speechSynthesizer(
    _ sender: AVSpeechSynthesizer, didPause utterance: AVSpeechUtterance
  ) {
    report(utterance, paused: true)
  }

  nonisolated func speechSynthesizer(
    _ sender: AVSpeechSynthesizer, didContinue utterance: AVSpeechUtterance
  ) {
    report(utterance, paused: false)
  }

  nonisolated func speechSynthesizer(
    _ sender: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance
  ) {
    deliver(utterance) { $0.finish($1) }
  }

  nonisolated func speechSynthesizer(
    _ sender: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance
  ) {
    deliver(utterance) { $0.finish($1, $1.cancellation) }
  }
}

/// `AVSpeechUtterance.rate` for a multiple of the voice's normal speed. Measured with the standard
/// Japanese and English voices: 0 is a little over half the normal speed, 0.5 the normal speed and
/// 1 four times that.
func appleRate(_ rate: Double) -> Float {
  let scale = [
    (0.56, 0), (0.67, 0.1), (0.77, 0.25), (0.91, 0.42), (1, 0.5), (1.29, 0.55), (1.6, 0.6),
    (2.11, 0.7), (2.8, 0.8), (4, 1),
  ]
  guard let next = scale.firstIndex(where: { rate <= $0.0 }) else { return 1 }
  guard next > 0 else { return 0 }
  let (low, high) = (scale[next - 1], scale[next])
  return Float(low.1 + (rate - low.0) / (high.0 - low.0) * (high.1 - low.1))
}
