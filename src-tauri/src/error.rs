use serde::Serialize;

/// Error sent to the interface: a stable `code` the UI can branch on, plus a
/// human-readable message (French, shown as-is in the feedback popin).
#[derive(Debug, Serialize)]
pub struct AppError {
    pub code: &'static str,
    pub message: String,
}

impl AppError {
    pub fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self { code, message: message.into() }
    }
}

impl From<std::io::Error> for AppError {
    fn from(e: std::io::Error) -> Self {
        let code = if e.kind() == std::io::ErrorKind::NotFound { "not-found" } else { "io" };
        Self::new(code, e.to_string())
    }
}
