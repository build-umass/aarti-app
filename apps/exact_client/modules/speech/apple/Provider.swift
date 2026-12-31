@preconcurrency import AVFoundation
import ExactAppModules
import ExactModules
import Foundation
@preconcurrency import Speech

final class SpeechModule: ExactModule {
  private let engine = AVAudioEngine()
  private var recognition: SFSpeechRecognitionTask?
  private var input: AudioInput?
  private var stops: [CheckedContinuation<String, Error>] = []
  private var starting = false
  private var transcript = ""
  private var failure: Error?
  private var generation = 0
  #if os(iOS)
    private var restoreAudio: (() -> Void)?
  #endif

  func startListening(
    context call: CallContext, args: LocalSpeech_StartListeningArgs
  ) async throws -> Bool {
    guard !starting, recognition == nil else { throw ModuleCallError.busy(resource: "microphone") }
    guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: args.locale)),
      recognizer.isAvailable, recognizer.supportsOnDeviceRecognition
    else {
      throw ModuleCallError.declaredRefusal(
        reason: "On-device speech is unavailable for this locale.")
    }
    starting = true
    defer { starting = false }
    transcript = ""
    failure = nil
    let current = generation
    guard try await self.context.request(.microphone, for: call) else { return false }
    try Task.checkCancellation()
    guard generation == current else { throw CancellationError() }
    let permission = await withCheckedContinuation { reply in
      // The answer can arrive on any queue.
      SFSpeechRecognizer.requestAuthorization { @Sendable in reply.resume(returning: $0) }
    }
    guard permission == .authorized else { return false }
    try Task.checkCancellation()
    guard generation == current else { throw CancellationError() }
    #if os(iOS)
      let audio = AVAudioSession.sharedInstance()
      let category = audio.category
      let mode = audio.mode
      let options = audio.categoryOptions
      try audio.setCategory(.record, mode: .measurement)
      restoreAudio = {
        guard audio.category == .record, audio.mode == .measurement else { return }
        try? audio.setActive(false, options: .notifyOthersOnDeactivation)
        try? audio.setCategory(category, mode: mode, options: options)
      }
      do {
        try audio.setActive(true)
      } catch {
        finish()
        throw error
      }
    #endif
    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0 else {
      finish()
      throw ModuleCallError.declaredRefusal(reason: "Microphone unavailable.")
    }
    let request = AudioInput()
    self.input = request
    request.audio.requiresOnDeviceRecognition = true
    request.audio.shouldReportPartialResults = true
    recognition = recognizer.recognitionTask(with: request.audio) { [weak self] result, error in
      // The recognizer calls back on the main queue.
      guard let self, self.generation == current else { return }
      if let result { self.transcript = result.bestTranscription.formattedString }
      // After Stop, an error ends the take with the words heard so far.
      if error != nil && self.input != nil {
        self.failure = ModuleCallError.declaredRefusal(reason: "Recognition stopped unexpectedly.")
      }
      if error != nil || result?.isFinal == true { self.finish() }
    }
    input.installTap(onBus: 0, bufferSize: 1024, format: format) { @Sendable buffer, _ in
      request.audio.append(buffer)
    }
    do {
      try engine.start()
      return true
    } catch {
      finish()
      throw error
    }
  }

  func stopListening(
    context call: CallContext, args: LocalSpeech_StopListeningArgs
  ) async throws -> String {
    guard recognition != nil else {
      finish()
      return try heard()
    }
    closeMicrophone()
    let take = generation
    // The recognizer sends its last words after the audio ends.
    let limit = Task {
      try await Task.sleep(for: .seconds(5))
      if generation == take { finish() }
    }
    defer { limit.cancel() }
    return try await withTaskCancellationHandler {
      try await withCheckedThrowingContinuation { stops.append($0) }
    } onCancel: {
      Task { @MainActor in
        if self.generation == take { self.discard() }
      }
    }
  }

  private func heard() throws -> String {
    if let failure { throw failure }
    return transcript
  }

  private func finish() {
    generation += 1
    closeMicrophone()
    recognition?.cancel()
    recognition = nil
    let waiting = stops
    stops = []
    for stop in waiting { stop.resume(with: Result { try heard() }) }
  }

  private func closeMicrophone() {
    #if os(iOS)
      defer {
        restoreAudio?()
        restoreAudio = nil
      }
    #endif
    guard let input else { return }
    self.input = nil
    engine.stop()
    engine.inputNode.removeTap(onBus: 0)
    input.audio.endAudio()
  }

  private func discard() {
    failure = CancellationError()
    finish()
  }

  override func destroy() {
    discard()
  }
}

// The audio callback sends buffers directly to the recognition request.
private final class AudioInput: @unchecked Sendable {
  let audio = SFSpeechAudioBufferRecognitionRequest()
}
