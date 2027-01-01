import ExactAppModules
import ExactModules
import GemmaKit
import UIKit

final class GemmaModule: ExactModule {
  private let gemma = Gemma()
  private var listeners: [UUID: AsyncStream<GemmaStatus>.Continuation] = [:]
  private var work: Task<Void, Never>?
  private var answer: Task<String, Error>?
  private var watches: [NSObjectProtocol] = []
  private var status = GemmaStatus(state: .checking, percent: 0) {
    didSet { for listener in listeners.values { listener.yield(status) } }
  }

  func gemmaStatus(context: CallContext) -> AsyncStream<GemmaStatus> {
    if status.state == .checking {
      settle()
      watch()
    }
    let id = UUID()
    return AsyncStream(bufferingPolicy: .bufferingNewest(1)) { listener in
      listeners[id] = listener
      listener.yield(status)
      listener.onTermination = { [weak self] _ in
        Task { @MainActor in self?.listeners[id] = nil }
      }
    }
  }

  func downloadGemma(context: CallContext, args: LocalGemma_DownloadGemmaArgs) async throws {
    guard work == nil, Gemma.supported else { return }
    status = GemmaStatus(state: .downloading, percent: status.percent)
    // A locked phone stops the download.
    UIApplication.shared.isIdleTimerDisabled = true
    work = Task {
      defer {
        work = nil
        UIApplication.shared.isIdleTimerDisabled = false
      }
      do {
        try await ModelFile.download { fraction in
          Task { @MainActor in self.progressed(fraction) }
        }
        status = GemmaStatus(state: .preparing, percent: 100)
        // The first answer is the slowest, so it is not left to a real question.
        _ = try await gemma.answer("Hi")
        settle()
      } catch {
        // Pause cancels the task. Everything else is a failure that a new try can mend.
        if Task.isCancelled { settle() } else { status = GemmaStatus(state: .failed, percent: status.percent) }
      }
    }
  }

  func pauseGemma(context: CallContext, args: LocalGemma_PauseGemmaArgs) async throws {
    work?.cancel()
    await work?.value
  }

  func deleteGemma(context: CallContext, args: LocalGemma_DeleteGemmaArgs) async throws {
    work?.cancel()
    await work?.value
    answer?.cancel()
    _ = await answer?.result
    defer { settle() }
    try await gemma.delete()
  }

  func askGemma(context: CallContext, args: LocalGemma_AskGemmaArgs) async throws -> String {
    guard status.state == .ready || (status.state == .checking && ModelFile.isReady), Gemma.supported else {
      throw ModuleCallError.declaredRefusal(reason: "The model is not on this phone.")
    }
    // The chat waits only for its latest question.
    while let earlier = answer {
      earlier.cancel()
      _ = await earlier.result
      if answer == earlier { answer = nil }
    }
    let task = Task { try await gemma.answer(args.prompt) }
    answer = task
    // The passage is on the screen already, so a slow phone keeps to that.
    let limit = Task {
      try await Task.sleep(for: .seconds(45))
      task.cancel()
    }
    defer {
      limit.cancel()
      if answer == task { answer = nil }
    }
    return try await task.value
  }

  private func progressed(_ fraction: Double) {
    let percent = (fraction * 100).rounded(.down)
    if status.state == .downloading, percent != status.percent {
      status = GemmaStatus(state: .downloading, percent: percent)
    }
  }

  /// What the files on the phone say.
  private func settle() {
    let state: GemmaState =
      !Gemma.supported ? .unsupported : ModelFile.isReady ? .ready : ModelFile.isPartial ? .paused : .absent
    status = GemmaStatus(state: state, percent: state == .paused ? status.percent : 0)
  }

  /// iOS ends an app that uses the GPU in the background, or that keeps too much memory.
  private func watch() {
    for name in [UIApplication.didEnterBackgroundNotification, UIApplication.didReceiveMemoryWarningNotification] {
      watches.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
        MainActor.assumeIsolated {
          guard let self else { return }
          self.answer?.cancel()
          Task { await self.gemma.unload() }
        }
      })
    }
  }

  override func destroy() {
    work?.cancel()
    answer?.cancel()
    for watch in watches { NotificationCenter.default.removeObserver(watch) }
  }
}
