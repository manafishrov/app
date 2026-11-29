fn main() {
  tauri_plugin::Builder::new(&["start_window_insets"])
    .android_path("android")
    .ios_path("ios")
    .build();
}
