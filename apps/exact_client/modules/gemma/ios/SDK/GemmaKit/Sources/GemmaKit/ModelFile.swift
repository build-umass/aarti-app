import CryptoKit
import Foundation

/// Gemma 4 E2B as one file on the phone: fetched in parts, then checked.
public enum ModelFile {
  static let name = "gemma-4-E2B-it.litertlm"
  /// One commit, so the file cannot change. Change these three together.
  private static let source = URL(
    string: "https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/ee5aff3ceb300961612fa38b314dd4ff8dfabea0/\(name)")!
  private static let size: Int64 = 2_481_831_936
  private static let checksum = "3bbd6af6e175fec302cf1a0ebbbf13a0dd15a446215e20abec980042d9f27415"

  private static let partSize: Int64 = 16 << 20
  /// The engine writes about 800 MB of prepared weights after the download.
  private static let spareSpace: Int64 = 1_000_000_000

  enum Trouble: Error { case damaged, noSpace, badReply }

  private static let folder = URL.applicationSupportDirectory.appending(path: "Gemma")
  static let whole = folder.appending(path: name)
  private static let partial = folder.appending(path: name + ".part")

  /// The file gets its name only after the check, so a file with the name is whole.
  public static var isReady: Bool { FileManager.default.fileExists(atPath: whole.path) }
  public static var isPartial: Bool { !isReady && length(partial) > 0 }

  private static func length(_ file: URL) -> Int64 {
    let facts = try? FileManager.default.attributesOfItem(atPath: file.path)
    return (facts?[.size] as? NSNumber)?.int64Value ?? 0
  }

  /// Fetches what is missing. A download that stopped goes on from where it was.
  public static func download(progress: @Sendable (Double) -> Void) async throws {
    if isReady { return }
    try prepareFolder()
    var have = length(partial)
    if have > size {
      try FileManager.default.removeItem(at: partial)
      have = 0
    }
    let room = try folder.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
      .volumeAvailableCapacityForImportantUsage ?? .max
    guard room > size - have + spareSpace else { throw Trouble.noSpace }

    if have == 0 { try Data().write(to: partial) }
    let session = URLSession(configuration: .ephemeral)
    defer { session.invalidateAndCancel() }
    let output = try FileHandle(forWritingTo: partial)
    defer { try? output.close() }
    try output.seekToEnd()
    while have < size {
      progress(Double(have) / Double(size))
      let part = try await fetch(have...min(have + partSize, size) - 1, with: session)
      try output.write(contentsOf: part)
      have += Int64(part.count)
    }
    try output.synchronize()
    progress(1)

    guard try await sha256(partial) == checksum else {
      try FileManager.default.removeItem(at: partial)
      throw Trouble.damaged
    }
    try FileManager.default.moveItem(at: partial, to: whole)
  }

  /// One part. A short loss of the connection does not end the download.
  private static func fetch(_ range: ClosedRange<Int64>, with session: URLSession) async throws -> Data {
    var request = URLRequest(url: source)
    request.setValue("bytes=\(range.lowerBound)-\(range.upperBound)", forHTTPHeaderField: "Range")
    var tries = 0
    while true {
      do {
        let (data, reply) = try await session.data(for: request)
        guard (reply as? HTTPURLResponse)?.statusCode == 206, data.count == range.count else {
          throw Trouble.badReply
        }
        return data
      } catch {
        try Task.checkCancellation()
        tries += 1
        if tries == 4 { throw error }
        try await Task.sleep(for: .seconds(tries * 2))
      }
    }
  }

  private static func prepareFolder() throws {
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    var target = folder
    try target.setResourceValues(values)
  }

  private static func sha256(_ file: URL) async throws -> String {
    let handle = try FileHandle(forReadingFrom: file)
    defer { try? handle.close() }
    var hash = SHA256()
    while try autoreleasepool(invoking: {
      guard let part = try handle.read(upToCount: 8 << 20), !part.isEmpty else { return false }
      hash.update(data: part)
      return true
    }) { try Task.checkCancellation() }
    return hash.finalize().map { String(format: "%02x", $0) }.joined()
  }

  static func delete() throws {
    let files = FileManager.default
    if files.fileExists(atPath: folder.path) { try files.removeItem(at: folder) }
    // The engine keeps its prepared weights beside the app's other caches.
    for file in try files.contentsOfDirectory(at: .cachesDirectory, includingPropertiesForKeys: nil)
    where file.lastPathComponent.hasPrefix(name) { try files.removeItem(at: file) }
  }
}
