import SwiftUI
import UIKit
import WebKit
import Capacitor

/// Hardened Capacitor Bridge ViewController for Orbit iOS:
/// - Disables overscroll bounce for native app feel
/// - Sets theme-matched background colour to prevent white flashes
/// - Automatically recovers if iOS terminates the WKWebView content process (e.g. WebGL memory pressure)
public final class OrbitBridgeViewController: CAPBridgeViewController {
    public override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 19/255, green: 19/255, blue: 18/255, alpha: 1)
                : UIColor(red: 247/255, green: 246/255, blue: 243/255, alpha: 1)
        }
        webView?.scrollView.bounces = false
        webView?.scrollView.contentInsetAdjustmentBehavior = .never
        webView?.isOpaque = false
        webView?.backgroundColor = .clear
    }

    public override func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        OrbitBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
