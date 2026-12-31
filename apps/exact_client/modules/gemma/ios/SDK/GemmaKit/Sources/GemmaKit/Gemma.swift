import CryptoKit
import Foundation
import LiteRTFoundation

/// The one model file the app uses, and the engine that runs it.
public actor Gemma {
  /// SHA-256 of the file at `LiteRTModel.gemma4_E2B.revision`. Change both together.
  private static let checksum = "3bbd6af6e175fec302cf1a0ebbbf13a0dd15a446215e20abec980042d9f27415"
  private static let verifiedKey = "gemma.verified"
  private static let model = LiteRTModel.gemma4_E2B

  public enum Trouble: Error { case damaged, notReady }

  private var chat: LiteRTChat?
  private var loading: Task<LiteRTChat, Error>?

  public init() {}

  public static var supported: Bool {
    Int64(ProcessInfo.processInfo.physicalMemory) >= model.minimumDeviceRAM
  }

  private static func file() throws -> URL {
    try LiteRTChat.defaultStorageDirectory().appendingPathComponent(model.fileName)
  }

  /// The whole file is here and matched its checksum.
  public static var isReady: Bool {
    guard let file = try? file(), FileManager.default.fileExists(atPath: file.path) else { return false }
    return UserDefaults.standard.string(forKey: verifiedKey) == checksum
  }

  /// A download was started, or it ended before the check.
  public static var isPartial: Bool {
    guard !isReady, let entries = try? ModelStorage().models() else { return false }
    return !entries.isEmpty
  }

  /// Fetches what is missing. A download that stopped goes on from where it was.
  public func download(progress: @escaping @Sendable (Double) -> Void) async throws {
    let path = try await LiteRTChat.ensureModel(Self.model, onProgress: { progress($0.fraction) })
    try Task.checkCancellation()
    guard !Self.isReady else { return }
    let sum = try await Task.detached { try Self.sha256(URL(fileURLWithPath: path)) }.value
    guard sum == Self.checksum else {
      try? delete()
      throw Trouble.damaged
    }
    UserDefaults.standard.set(sum, forKey: Self.verifiedKey)
  }

  private static func sha256(_ file: URL) throws -> String {
    let handle = try FileHandle(forReadingFrom: file)
    defer { try? handle.close() }
    var hash = SHA256()
    while try autoreleasepool(invoking: {
      guard let part = try handle.read(upToCount: 8 << 20), !part.isEmpty else { return false }
      hash.update(data: part)
      return true
    }) {}
    return hash.finalize().map { String(format: "%02x", $0) }.joined()
  }

  /// The first load after a download prepares the model for this phone and can take a minute.
  @discardableResult
  public func load() async throws -> LiteRTChat {
    if let chat { return chat }
    guard Self.isReady else { throw Trouble.notReady }
    let task = loading ?? Task {
      // One best answer, the same each time: this is a lookup, not a conversation.
      try await LiteRTChat(
        Self.model, modalities: [], sampler: SamplerConfig(topK: 1, topP: 1, temperature: 1))
    }
    loading = task
    defer { loading = nil }
    let loaded = try await task.value
    chat = loaded
    return loaded
  }

  /// Each question starts a new conversation, so nothing of an earlier one remains.
  public func answer(_ prompt: String) async throws -> String {
    let chat = try await load()
    try await chat.reset()
    return try await chat.respond(prompt)
  }

  /// Gives back the memory. The file stays.
  public func unload() { chat = nil }

  public func delete() throws {
    chat = nil
    UserDefaults.standard.removeObject(forKey: Self.verifiedKey)
    let storage = ModelStorage()
    for entry in try storage.models() { try storage.delete(entry) }
    // The engine keeps about 800 MB of prepared weights beside the app's other caches.
    let files = FileManager.default
    guard let caches = files.urls(for: .cachesDirectory, in: .userDomainMask).first else { return }
    for file in try files.contentsOfDirectory(at: caches, includingPropertiesForKeys: nil)
    where file.lastPathComponent.hasPrefix(Self.model.fileName) { try files.removeItem(at: file) }
  }
}
