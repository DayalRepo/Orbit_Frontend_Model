import SwiftUI
import UIKit
import Capacitor

/// Hardened Capacitor Bridge ViewController for Orbit iOS:
/// - Disables overscroll bounce and automatic scroll-view inset drift for native app feel
/// - Sets theme-matched Light/Dark background colour to prevent flashes behind the keyboard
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
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        OrbitBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
