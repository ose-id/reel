use serde::{Serialize, Serializer};

use crate::model::Message;

/// Satu tipe error untuk seluruh backend. Ke frontend dikirim sebagai [`Message`] berkode,
/// yang diterjemahkan sesuai bahasa UI.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("dibatalkan")]
    Cancelled,
    /// Input tidak valid atau konversi gagal.
    #[error("{0:?}")]
    Message(Message),
    #[error("gagal mengakses file: {0}")]
    Io(#[from] std::io::Error),
}

impl AppError {
    pub fn message(&self) -> Message {
        match self {
            Self::Cancelled => Message::Cancelled,
            Self::Message(message) => message.clone(),
            Self::Io(err) => Message::FileAccess {
                detail: err.to_string(),
            },
        }
    }
}

impl From<Message> for AppError {
    fn from(message: Message) -> Self {
        Self::Message(message)
    }
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error> {
        self.message().serialize(serializer)
    }
}

pub type Result<T> = std::result::Result<T, AppError>;
