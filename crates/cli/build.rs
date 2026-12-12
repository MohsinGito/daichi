//! Windows gives the main thread 1 MB of stack (Linux and macOS give 8 MB), and a debug build of
//! the command tree overflows it before any command runs. Ask the linker for the same 8 MB.

fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    let arg = if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") {
        "/STACK:8388608"
    } else {
        "-Wl,--stack,8388608"
    };
    println!("cargo:rustc-link-arg-bins={arg}");
}
