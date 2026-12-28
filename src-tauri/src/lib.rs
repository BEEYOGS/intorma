mod policy;

use policy::{configured_app_url, decide_navigation, is_openable_external, NavigationDecision};
use tauri::webview::NewWindowResponse;
use tauri::{Theme, Url, WebviewUrl, WebviewWindowBuilder};

const APP_NAME: &str = "in.torma";
const WINDOW_LABEL: &str = "main";

/// Buka tautan di browser / aplikasi email / telepon bawaan sistem.
fn open_in_browser(url: &Url) {
    let target = url.to_string();
    std::thread::spawn(move || {
        if let Err(error) = open::that(&target) {
            eprintln!("[in.torma] gagal membuka tautan eksternal {target}: {error}");
        }
    });
}

fn handle_navigation(url: &Url, app_url: &Url) -> bool {
    match decide_navigation(url, app_url) {
        NavigationDecision::Allow => true,
        NavigationDecision::OpenExternal => {
            open_in_browser(url);
            false
        }
        NavigationDecision::Block => false,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_url = configured_app_url(
                std::env::var("INTORMA_NATIVE_URL").ok(),
                cfg!(debug_assertions),
            );
            let nav_url = app_url.clone();

            WebviewWindowBuilder::new(app, WINDOW_LABEL, WebviewUrl::External(app_url))
                .title(APP_NAME)
                .inner_size(1280.0, 820.0)
                .min_inner_size(360.0, 600.0)
                .center()
                .theme(Some(Theme::Dark))
                .background_color(tauri::window::Color(9, 9, 11, 255))
                .on_navigation(move |url| handle_navigation(url, &nav_url))
                .on_new_window(move |url, _features| {
                    // Jendela pop-up tidak pernah dibuat di dalam aplikasi;
                    // tautan yang sah dibuka di browser sistem.
                    if is_openable_external(&url) {
                        open_in_browser(&url);
                    }
                    NewWindowResponse::Deny
                })
                .build()?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("gagal menjalankan aplikasi native in.torma");
}
