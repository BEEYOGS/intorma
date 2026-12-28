//! Kebijakan URL untuk cangkang native in.torma.
//!
//! Halaman produksi dimuat dari origin aplikasi. Tautan ke origin lain
//! (WhatsApp, Drive, Midtrans, media sosial) dibuka di browser sistem, bukan
//! di dalam WebView, agar situs pihak ketiga tidak pernah mendapat konteks
//! jendela aplikasi. Skema berbahaya seperti `file:`/`javascript:` ditolak.
use tauri::Url;

pub const PRODUCTION_URL: &str = "https://in-torma.vercel.app";
pub const DEVELOPMENT_URL: &str = "http://localhost:3000";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NavigationDecision {
    Allow,
    OpenExternal,
    Block,
}

fn is_loopback_host(host: &str) -> bool {
    matches!(host, "localhost" | "127.0.0.1" | "::1" | "[::1]")
}

/// URL dasar hanya boleh HTTPS, atau HTTP ke loopback (uji lokal / dev).
pub fn parse_app_url(raw: &str) -> Option<Url> {
    let url = Url::parse(raw.trim()).ok()?;
    if !url.username().is_empty() || url.password().is_some() {
        return None;
    }
    let host = url.host_str()?;
    match url.scheme() {
        "https" => Some(url),
        "http" if is_loopback_host(host) => Some(url),
        _ => None,
    }
}

/// `INTORMA_NATIVE_URL` (bila valid) menang; selain itu dev memakai server
/// lokal dan rilis memakai produksi.
pub fn configured_app_url(override_url: Option<String>, is_dev: bool) -> Url {
    if let Some(raw) = override_url.as_deref() {
        match parse_app_url(raw) {
            Some(url) => return url,
            None => {
                eprintln!(
                    "[in.torma] INTORMA_NATIVE_URL diabaikan (wajib https atau http localhost): {raw}"
                );
            }
        }
    }
    let fallback = if is_dev {
        DEVELOPMENT_URL
    } else {
        PRODUCTION_URL
    };
    Url::parse(fallback).expect("URL bawaan in.torma harus valid")
}

pub fn same_origin(target: &Url, app: &Url) -> bool {
    target.scheme().eq_ignore_ascii_case(app.scheme())
        && target.host_str() == app.host_str()
        && target.port_or_known_default() == app.port_or_known_default()
}

/// Skema yang aman diserahkan ke browser / aplikasi sistem.
pub fn is_openable_external(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https" | "mailto" | "tel")
}

pub fn decide_navigation(target: &Url, app: &Url) -> NavigationDecision {
    if same_origin(target, app) {
        return NavigationDecision::Allow;
    }
    if is_openable_external(target) {
        return NavigationDecision::OpenExternal;
    }
    NavigationDecision::Block
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parsed(raw: &str) -> Url {
        Url::parse(raw).unwrap()
    }

    #[test]
    fn default_url_mengikuti_mode_dev_atau_rilis() {
        assert_eq!(
            configured_app_url(None, true).as_str(),
            "http://localhost:3000/"
        );
        assert_eq!(
            configured_app_url(None, false).as_str(),
            "https://in-torma.vercel.app/"
        );
    }

    #[test]
    fn override_hanya_menerima_https_atau_http_loopback() {
        assert_eq!(
            configured_app_url(Some("https://staging.example.id".into()), false).as_str(),
            "https://staging.example.id/"
        );
        assert_eq!(
            configured_app_url(Some("http://localhost:3100".into()), false).as_str(),
            "http://localhost:3100/"
        );
        assert_eq!(
            configured_app_url(Some("http://127.0.0.1:9000".into()), false).as_str(),
            "http://127.0.0.1:9000/"
        );
        for buruk in [
            "http://evil.example",
            "http://192.168.1.10:3000",
            "file:///C:/Windows/System32/calc.exe",
            "javascript:alert(1)",
            "https://user:pass@evil.example",
            "bukan-url",
        ] {
            assert_eq!(
                configured_app_url(Some(buruk.into()), false).as_str(),
                "https://in-torma.vercel.app/",
                "override {buruk} harus ditolak"
            );
        }
    }

    #[test]
    fn origin_sama_diizinkan_termasuk_rute_dan_hash() {
        let app = parsed("https://in-torma.vercel.app/");
        for raw in [
            "https://in-torma.vercel.app/",
            "https://in-torma.vercel.app/admin/pelanggan?wa=6281200000011",
            "https://in-torma.vercel.app/nota/INT-251226001#cetak",
        ] {
            assert_eq!(
                decide_navigation(&parsed(raw), &app),
                NavigationDecision::Allow,
                "{raw}"
            );
        }
    }

    #[test]
    fn origin_berbeda_dibuka_di_browser_sistem() {
        let app = parsed("https://in-torma.vercel.app/");
        for raw in [
            "https://wa.me/6289617607952",
            "https://drive.google.com/file/d/abc/view",
            "https://app.midtrans.com/snap/v2/vtweb/abc",
            "http://contoh.id/artikel",
            "http://in-torma.vercel.app/",
            "mailto:halo@intorma.id",
            "tel:+6289617607952",
        ] {
            let target = parsed(raw);
            assert_eq!(
                decide_navigation(&target, &app),
                NavigationDecision::OpenExternal,
                "{raw}"
            );
            assert!(is_openable_external(&target), "{raw}");
        }
    }

    #[test]
    fn subdomain_port_berbeda_dan_lookalike_tidak_pernah_dimuat_di_webview() {
        let app = parsed("https://in-torma.vercel.app/");
        for raw in [
            "https://in-torma.vercel.app:8443/",
            "https://in-torma.vercel.app.evil.example/",
            "https://evil-in-torma.vercel.app/",
        ] {
            let target = parsed(raw);
            assert!(!same_origin(&target, &app), "{raw}");
            assert_eq!(
                decide_navigation(&target, &app),
                NavigationDecision::OpenExternal,
                "{raw}"
            );
        }
    }

    #[test]
    fn skema_berbahaya_ditolak_dan_tidak_pernah_dibuka() {
        let app = parsed("https://in-torma.vercel.app/");
        for raw in [
            "file:///C:/Windows/System32/calc.exe",
            "javascript:alert(1)",
            "data:text/html,<h1>x</h1>",
            "blob:https://in-torma.vercel.app/123",
            "ftp://contoh.id/berkas",
        ] {
            let target = parsed(raw);
            assert_eq!(
                decide_navigation(&target, &app),
                NavigationDecision::Block,
                "{raw}"
            );
            assert!(!is_openable_external(&target), "{raw}");
        }
    }
}
