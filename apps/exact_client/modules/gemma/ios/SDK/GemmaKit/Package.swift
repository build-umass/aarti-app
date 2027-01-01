// swift-tools-version: 5.9
import PackageDescription

let package = Package(
  name: "GemmaKit",
  platforms: [.iOS(.v16), .macOS(.v13)],
  products: [.library(name: "GemmaKit", targets: ["GemmaKit"])],
  dependencies: [
    .package(url: "https://github.com/google-ai-edge/LiteRT-LM.git", exact: "0.21.0")
  ],
  targets: [
    .target(
      name: "GemmaKit",
      dependencies: [.product(name: "LiteRTLM", package: "LiteRT-LM")])
  ]
)
