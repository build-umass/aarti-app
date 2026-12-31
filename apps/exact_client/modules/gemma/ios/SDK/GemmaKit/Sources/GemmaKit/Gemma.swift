import Foundation
import LiteRTLM

/// The one model that the app uses, run by Google's LiteRT-LM.
public actor Gemma {
  public enum Trouble: Error { case notReady, cutOff }

  private var engine: Engine?
  private var loading: Task<Engine, Error>?

  public init() {}

  /// Phones sold with 8 GB report a little less.
  public static var supported: Bool { ProcessInfo.processInfo.physicalMemory >= 7_000_000_000 }
  public static var isReady: Bool { ModelFile.isReady }
  public static var isPartial: Bool { ModelFile.isPartial }

  public nonisolated func download(progress: @escaping @Sendable (Double) -> Void) async throws {
    try await ModelFile.download(progress: progress)
  }

  /// The first load after a download prepares the model for this phone and can take a minute.
  private func load() async throws -> Engine {
    if let engine { return engine }
    guard Self.isReady else { throw Trouble.notReady }
    let task = loading ?? Task {
      let engine = Engine(
        engineConfig: try EngineConfig(
          modelPath: ModelFile.whole.path, backend: .gpu, maxNumTokens: 2048,
          cacheDir: URL.cachesDirectory.path))
      try await engine.initialize()
      return engine
    }
    loading = task
    defer { loading = nil }
    let loaded = try await task.value
    engine = loaded
    return loaded
  }

  /// Each question starts a new conversation, so nothing of an earlier one remains.
  public func answer(_ prompt: String) async throws -> String {
    let engine = try await load()
    try Task.checkCancellation()
    // One best answer, the same each time: this is a lookup, not a conversation.
    let conversation = try await engine.createConversation(
      with: ConversationConfig(samplerConfig: SamplerConfig(topK: 1, topP: 1, temperature: 1)))
    // Also stops an answer that nobody waits for any more.
    defer { conversation.close() }
    var text = ""
    for try await part in conversation.sendMessageStream(Message(prompt)) {
      text += part.toString
      // Half an answer about the law can mislead.
      if part.finishReason == "max_tokens" { throw Trouble.cutOff }
    }
    try Task.checkCancellation()
    return text
  }

  /// Gives back the memory. The file stays.
  public func unload() { engine = nil }

  public func delete() throws {
    engine = nil
    try ModelFile.delete()
  }
}
