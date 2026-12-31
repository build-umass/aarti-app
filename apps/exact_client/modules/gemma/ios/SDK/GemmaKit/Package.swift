// swift-tools-version: 5.9
import PackageDescription

let package = Package(
  name: "GemmaKit",
  platforms: [.iOS(.v16), .macOS(.v13)],
  products: [.library(name: "GemmaKit", targets: ["GemmaKit"])],
  dependencies: [
    .package(url: "https://github.com/john-rocky/swift-litert-lm.git", exact: "0.8.0")
  ],
  targets: [
    .target(
      name: "GemmaKit",
      dependencies: [.product(name: "LiteRTFoundation", package: "swift-litert-lm")])
  ]
)
