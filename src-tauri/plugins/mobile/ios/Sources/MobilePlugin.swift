import Tauri
import UIKit
import UniformTypeIdentifiers
import WebKit

struct GamepadStreamArgs: Decodable {
  let channel: Channel
}

struct WindowInsetsStreamArgs: Decodable {
  let channel: Channel
}

/// The window's safe area in points, which are CSS pixels in the WebView.
struct WindowInsets: Encodable {
  let left: Double
  let top: Double
  let right: Double
  let bottom: Double
  let imeBottom: Double
  let width: Double
  /// The side with the Dynamic Island in landscape. iOS insets both sides.
  let cutout: String?
}

struct VibrateGamepadArgs: Decodable {
  let index: Int
  let lowFreq: Float
  let highFreq: Float
  let durationMs: Int
}

struct DirectoryArgs: Decodable {
  let directory: String
}

struct SaveToDirectoryArgs: Decodable {
  let source: String
  let directory: String
  let fileName: String
  let mimeType: String
}

struct ExportFileArgs: Decodable {
  let source: String
  let fileName: String
  let mimeType: String
}

struct ImportFileArgs: Decodable {
  let mimeTypes: [String]
}

struct PickedDirectory: Encodable {
  let directory: String
  let name: String
}

struct PickDirectoryResponse: Encodable {
  let directory: PickedDirectory?
}

struct NameResponse: Encodable {
  let name: String
}

struct LocationResponse: Encodable {
  let location: String
}

struct SavedResponse: Encodable {
  let saved: Bool
}

struct ImportFileResponse: Encodable {
  let path: String?
}

class MobilePlugin: Plugin {
  private let gamepads = GamepadInput()
  private let storage = DocumentStorage()
  // UIDocumentPickerViewController holds its delegate weakly.
  private var pickerDelegate: DocumentPickerDelegate?
  private weak var webview: WKWebView?
  private var insetsChannel: Channel?

  @objc public override func load(webview: WKWebView) {
    self.webview = webview
    // The ROV stops its thrusters when control input stops, so the screen
    // must not lock while piloting.
    DispatchQueue.main.async {
      UIApplication.shared.isIdleTimerDisabled = true
      // WKWebView covers the controller; CSS safe areas protect controls,
      // while the scene draws behind the cutout and home indicator.
      webview.scrollView.contentInsetAdjustmentBehavior = .never
      self.deferHomeGesture()
      self.watchSafeArea(of: webview)
    }
  }

  /// WebKit can keep reporting the portrait env(safe-area-inset-*) after the
  /// phone turns to landscape, so the page takes the insets from UIKit
  /// instead, as on Android.
  @objc public func startWindowInsets(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(WindowInsetsStreamArgs.self)
    DispatchQueue.main.async {
      self.insetsChannel = args.channel
      self.sendWindowInsets()
    }
    invoke.resolve()
  }

  private func watchSafeArea(of webview: WKWebView) {
    let probe = SafeAreaProbe(frame: webview.bounds)
    probe.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    probe.isUserInteractionEnabled = false
    probe.onChange = { [weak self] in self?.sendWindowInsets() }
    webview.addSubview(probe)
    // Turning straight from one landscape side to the other keeps the insets
    // and the size, so only the orientation tells the island has moved.
    UIDevice.current.beginGeneratingDeviceOrientationNotifications()
    NotificationCenter.default.addObserver(
      forName: UIDevice.orientationDidChangeNotification, object: nil, queue: .main
    ) { [weak self] _ in
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self?.sendWindowInsets() }
    }
  }

  private func sendWindowInsets() {
    guard let channel = insetsChannel, let window = webview?.window else {
      return
    }
    let safe = window.safeAreaInsets
    let cutout: String?
    switch window.windowScene?.interfaceOrientation {
    // The home side is on the right, so the top of the phone is on the left.
    case .landscapeRight: cutout = "left"
    case .landscapeLeft: cutout = "right"
    default: cutout = nil
    }
    let insets = WindowInsets(
      left: safe.left, top: safe.top, right: safe.right, bottom: safe.bottom, imeBottom: 0,
      width: window.bounds.width, cutout: cutout)
    do {
      try channel.send(insets)
    } catch {
      Logger.error("Failed to send window insets: \(error)")
    }
  }

  /// Dims the home bar and makes leaving the app take two swipes, so a thumb
  /// on the sticks cannot swipe the pilot out of the app.
  ///
  /// UIKit asks the root view controller which edges defer system gestures.
  /// Tauri owns that controller and exposes a setter for its answer, which
  /// UIKit itself does not declare, so it is called through the runtime.
  private func deferHomeGesture() {
    let selector = NSSelectorFromString("setPreferredScreenEdgesDeferringSystemGestures:")
    guard let controller = manager.viewController, controller.responds(to: selector) else {
      return
    }
    typealias Setter = @convention(c) (AnyObject, Selector, UInt) -> Void
    let setter = unsafeBitCast(controller.method(for: selector), to: Setter.self)
    setter(controller, selector, UIRectEdge.bottom.rawValue)
  }

  @objc public func startGamepadStream(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(GamepadStreamArgs.self)
    DispatchQueue.main.async {
      self.gamepads.start(channel: args.channel)
    }
    invoke.resolve()
  }

  @objc public func vibrateGamepad(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(VibrateGamepadArgs.self)
    DispatchQueue.main.async {
      self.gamepads.vibrate(
        index: args.index, lowFreq: args.lowFreq, highFreq: args.highFreq,
        durationMs: args.durationMs)
    }
    invoke.resolve()
  }

  // iOS routes a directly connected subnet over its own interface, so neither
  // the ethernet tether nor Wi-Fi needs binding.
  @objc public func setRovAddress(_ invoke: Invoke) throws {
    invoke.resolve()
  }

  @objc public func pickDirectory(_ invoke: Invoke) throws {
    present(
      UIDocumentPickerViewController(forOpeningContentTypes: [.folder]),
      onPick: { urls in
        guard let url = urls.first else {
          invoke.resolve(PickDirectoryResponse(directory: nil))
          return
        }
        do {
          let directory = try self.storage.retainDirectory(url)
          invoke.resolve(
            PickDirectoryResponse(
              directory: PickedDirectory(directory: directory, name: url.lastPathComponent)))
        } catch {
          invoke.reject(error.localizedDescription)
        }
      },
      onCancel: { invoke.resolve(PickDirectoryResponse(directory: nil)) })
  }

  @objc public func describeDirectory(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(DirectoryArgs.self)
    let name = try storage.describeDirectory(args.directory)
    invoke.resolve(NameResponse(name: name))
  }

  @objc public func saveToDirectory(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(SaveToDirectoryArgs.self)
    // Recordings can be large, so copy off the main thread.
    DispatchQueue.global(qos: .userInitiated).async {
      do {
        let location = try self.storage.saveToDirectory(
          source: URL(fileURLWithPath: args.source), directory: args.directory,
          fileName: args.fileName)
        invoke.resolve(LocationResponse(location: location))
      } catch {
        invoke.reject(error.localizedDescription)
      }
    }
  }

  @objc public func exportFile(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(ExportFileArgs.self)
    let source = URL(fileURLWithPath: args.source)
    present(
      UIDocumentPickerViewController(forExporting: [source], asCopy: true),
      onPick: { _ in invoke.resolve(SavedResponse(saved: true)) },
      onCancel: { invoke.resolve(SavedResponse(saved: false)) })
  }

  @objc public func importFile(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(ImportFileArgs.self)
    let types = args.mimeTypes.compactMap { mimeType in
      mimeType == "*/*" ? UTType.item : UTType(mimeType: mimeType)
    }
    present(
      UIDocumentPickerViewController(
        forOpeningContentTypes: types.isEmpty ? [.item] : types, asCopy: true),
      onPick: { urls in invoke.resolve(ImportFileResponse(path: urls.first?.path)) },
      onCancel: { invoke.resolve(ImportFileResponse(path: nil)) })
  }

  private func present(
    _ picker: UIDocumentPickerViewController, onPick: @escaping ([URL]) -> Void,
    onCancel: @escaping () -> Void
  ) {
    DispatchQueue.main.async {
      let delegate = DocumentPickerDelegate(
        onPick: { urls in
          self.pickerDelegate = nil
          onPick(urls)
        },
        onCancel: {
          self.pickerDelegate = nil
          onCancel()
        })
      self.pickerDelegate = delegate
      picker.delegate = delegate
      picker.modalPresentationStyle = .fullScreen
      self.manager.viewController?.present(picker, animated: true)
    }
  }
}

/// An empty view over the WebView that reports when UIKit changes the safe
/// area or lays out for a new size.
final class SafeAreaProbe: UIView {
  var onChange: (() -> Void)?

  override func safeAreaInsetsDidChange() {
    super.safeAreaInsetsDidChange()
    onChange?()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    onChange?()
  }
}

final class DocumentPickerDelegate: NSObject, UIDocumentPickerDelegate {
  private let onPick: ([URL]) -> Void
  private let onCancel: () -> Void

  init(onPick: @escaping ([URL]) -> Void, onCancel: @escaping () -> Void) {
    self.onPick = onPick
    self.onCancel = onCancel
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL])
  {
    onPick(urls)
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    onCancel()
  }
}

@_cdecl("init_plugin_manafish_mobile")
func initPlugin() -> Plugin {
  return MobilePlugin()
}
