//! The AI assistant's side of the application (GUIDE.md, E): the API key in the OS keychain,
//! and the calls to the Anthropic Messages API. The key never leaves this side: the interface only
//! asks whether there is one, sets it, or deletes it.
//!
//! `PV_ANTHROPIC_URL` points the calls somewhere else (a local stand-in server used for tests) and
//! `PV_KEYRING_SERVICE` names another keychain entry, so a test never touches the real key.

use crate::error::AppError;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::ipc::Channel;

const DEFAULT_URL: &str = "https://api.anthropic.com";
const API_VERSION: &str = "2023-06-01";
const ACCOUNT: &str = "anthropic-api-key";

fn base_url() -> String {
    std::env::var("PV_ANTHROPIC_URL").unwrap_or_else(|_| DEFAULT_URL.to_string())
}

fn entry() -> Result<keyring::Entry, AppError> {
    let service = std::env::var("PV_KEYRING_SERVICE").unwrap_or_else(|_| "PersonalVision".to_string());
    keyring::Entry::new(&service, ACCOUNT).map_err(|e| AppError::new("keychain", format!("Trousseau indisponible : {e}")))
}

pub fn has_key() -> bool {
    entry().and_then(|e| e.get_password().map_err(|e| AppError::new("keychain", e.to_string()))).is_ok()
}

pub fn set_key(key: &str) -> Result<(), AppError> {
    let key = key.trim();
    if key.is_empty() {
        return Err(AppError::new("no-key", "La clé est vide."));
    }
    entry()?.set_password(key).map_err(|e| AppError::new("keychain", format!("Impossible d'enregistrer la clé dans le trousseau : {e}")))
}

pub fn delete_key() -> Result<(), AppError> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(AppError::new("keychain", format!("Impossible de supprimer la clé du trousseau : {e}"))),
    }
}

fn read_key() -> Result<String, AppError> {
    entry()?
        .get_password()
        .map_err(|_| AppError::new("no-key", "Aucune clé d'API : saisissez-la dans l'onglet Assistant IA."))
}

/// What the interface asks of the assistant for one request.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatRequest {
    pub model: String,
    pub max_tokens: u32,
    pub system: String,
    pub messages: Vec<Message>,
    /// `low` … `max`; none for a model that has no such setting.
    pub effort: Option<String>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct Message {
    pub role: String,
    pub content: String,
}

/// What the interface is told as the answer comes in.
#[derive(Debug, Serialize, Clone, PartialEq)]
#[serde(tag = "event", content = "data", rename_all = "camelCase")]
pub enum ChatEvent {
    /// A piece of the answer.
    Text { text: String },
    /// Tokens sent (`input`, cache included) and received (`output`) so far, as the API counts them.
    Usage { input: u64, output: u64 },
    /// The answer is over; `stop` is the API's stop reason (or `cancelled`).
    Done { stop: String },
    Error { message: String },
}

/// A user-facing sentence for an error answer of the API.
pub fn describe_api_error(status: u16, body: &str) -> String {
    let detail = serde_json::from_str::<Value>(body)
        .ok()
        .and_then(|v| v["error"]["message"].as_str().map(str::to_owned))
        .unwrap_or_default();
    let what = match status {
        401 => "La clé d'API est refusée : vérifiez-la.".to_string(),
        403 => "Cette clé n'a pas le droit de faire cette demande.".to_string(),
        404 => "Modèle introuvable : choisissez-en un autre.".to_string(),
        413 => "Le texte envoyé est trop long pour ce modèle : choisissez une portée plus petite.".to_string(),
        429 => "Limite d'utilisation atteinte : réessayez dans un moment.".to_string(),
        500..=599 => "Le service d'Anthropic est indisponible ou surchargé : réessayez dans un moment.".to_string(),
        _ => "La demande a été refusée.".to_string(),
    };
    if detail.is_empty() || status == 401 {
        what
    } else {
        format!("{what} ({detail})")
    }
}

/// One `data:` payload of the streaming answer, as the events to pass on. `stop` keeps the stop reason
/// until the end of the message.
pub fn read_stream_event(data: &str, input: &mut u64, stop: &mut String) -> Vec<ChatEvent> {
    let Ok(v) = serde_json::from_str::<Value>(data) else { return vec![] };
    match v["type"].as_str() {
        Some("message_start") => {
            let u = &v["message"]["usage"];
            *input = ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"].iter().map(|k| u[*k].as_u64().unwrap_or(0)).sum();
            vec![ChatEvent::Usage { input: *input, output: u["output_tokens"].as_u64().unwrap_or(0) }]
        }
        Some("content_block_delta") if v["delta"]["type"] == "text_delta" => {
            vec![ChatEvent::Text { text: v["delta"]["text"].as_str().unwrap_or_default().to_string() }]
        }
        Some("message_delta") => {
            if let Some(reason) = v["delta"]["stop_reason"].as_str() {
                *stop = reason.to_string();
            }
            vec![ChatEvent::Usage { input: *input, output: v["usage"]["output_tokens"].as_u64().unwrap_or(0) }]
        }
        Some("error") => vec![ChatEvent::Error { message: describe_api_error(500, &data.to_string()) }],
        _ => vec![],
    }
}

/// The error for an answer that is not a success; its code says what the interface may do about it
/// (`api-401`: ask for the key again).
fn api_error(status: u16, body: &str) -> AppError {
    let code = match status {
        401 => "api-401",
        429 => "api-429",
        500..=599 => "api-5xx",
        _ => "api",
    };
    AppError::new(code, describe_api_error(status, body))
}

fn client() -> Result<reqwest::Client, AppError> {
    reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| AppError::new("network", e.to_string()))
}

fn network_error(e: reqwest::Error) -> AppError {
    AppError::new("network", format!("Pas de connexion à l'API d'Anthropic : {e}"))
}

/// Sends the conversation and streams the answer back through `on_event`.
pub async fn chat(req: ChatRequest, on_event: Channel<ChatEvent>) -> Result<(), AppError> {
    let key = read_key()?;
    let mut body = json!({
        "model": req.model,
        "max_tokens": req.max_tokens,
        "stream": true,
        "system": req.system,
        "messages": req.messages,
    });
    if let Some(effort) = req.effort {
        body["output_config"] = json!({ "effort": effort });
    }
    let response = client()?
        .post(format!("{}/v1/messages", base_url()))
        .header("x-api-key", key)
        .header("anthropic-version", API_VERSION)
        .json(&body)
        .send()
        .await
        .map_err(network_error)?;
    let status = response.status();
    if !status.is_success() {
        let text = response.text().await.unwrap_or_default();
        return Err(api_error(status.as_u16(), &text));
    }

    let mut stream = response.bytes_stream();
    let mut pending = String::new();
    let (mut input, mut stop) = (0u64, String::from("end_turn"));
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(network_error)?;
        pending.push_str(&String::from_utf8_lossy(&chunk));
        // events end with a blank line; a chunk may hold several, or half of one
        while let Some(end) = pending.find("\n\n") {
            let block: String = pending.drain(..end + 2).collect();
            for line in block.lines() {
                if let Some(data) = line.strip_prefix("data:") {
                    for event in read_stream_event(data.trim(), &mut input, &mut stop) {
                        let _ = on_event.send(event);
                    }
                }
            }
        }
    }
    let _ = on_event.send(ChatEvent::Done { stop });
    Ok(())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelInfo {
    pub id: String,
    pub display_name: String,
}

/// The models the key can use (the interface keeps those it knows how to configure).
pub async fn list_models() -> Result<Vec<ModelInfo>, AppError> {
    let key = read_key()?;
    let response = client()?
        .get(format!("{}/v1/models?limit=100", base_url()))
        .header("x-api-key", key)
        .header("anthropic-version", API_VERSION)
        .send()
        .await
        .map_err(network_error)?;
    let status = response.status();
    let text = response.text().await.map_err(network_error)?;
    if !status.is_success() {
        return Err(api_error(status.as_u16(), &text));
    }
    let v: Value = serde_json::from_str(&text).map_err(|e| AppError::new("api", format!("Réponse illisible : {e}")))?;
    Ok(v["data"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|m| {
                    let id = m["id"].as_str()?.to_string();
                    Some(ModelInfo { display_name: m["display_name"].as_str().unwrap_or(&id).to_string(), id })
                })
                .collect()
        })
        .unwrap_or_default())
}

/// How many tokens a request would take, counted by the API without running it.
pub async fn count_tokens(model: String, system: String, messages: Vec<Message>) -> Result<u64, AppError> {
    let key = read_key()?;
    let response = client()?
        .post(format!("{}/v1/messages/count_tokens", base_url()))
        .header("x-api-key", key)
        .header("anthropic-version", API_VERSION)
        .json(&json!({ "model": model, "system": system, "messages": messages }))
        .send()
        .await
        .map_err(network_error)?;
    let status = response.status();
    let text = response.text().await.map_err(network_error)?;
    if !status.is_success() {
        return Err(api_error(status.as_u16(), &text));
    }
    let v: Value = serde_json::from_str(&text).map_err(|e| AppError::new("api", format!("Réponse illisible : {e}")))?;
    v["input_tokens"].as_u64().ok_or_else(|| AppError::new("api", "Réponse inattendue du comptage de tokens."))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn feed(lines: &[&str]) -> (Vec<ChatEvent>, String) {
        let (mut input, mut stop) = (0u64, "end_turn".to_string());
        let events = lines.iter().flat_map(|l| read_stream_event(l, &mut input, &mut stop)).collect();
        (events, stop)
    }

    #[test]
    fn a_streamed_answer_gives_text_usage_and_the_stop_reason() {
        let (events, stop) = feed(&[
            r#"{"type":"message_start","message":{"usage":{"input_tokens":120,"cache_read_input_tokens":30,"output_tokens":1}}}"#,
            r#"{"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}"#,
            r#"{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Bon"}}"#,
            r#"{"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":""}}"#,
            r#"{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"jour"}}"#,
            r#"{"type":"message_delta","delta":{"stop_reason":"max_tokens"},"usage":{"output_tokens":42}}"#,
            r#"{"type":"message_stop"}"#,
        ]);
        assert_eq!(
            events,
            vec![
                ChatEvent::Usage { input: 150, output: 1 },
                ChatEvent::Text { text: "Bon".into() },
                ChatEvent::Text { text: "jour".into() },
                ChatEvent::Usage { input: 150, output: 42 },
            ]
        );
        assert_eq!(stop, "max_tokens");
    }

    #[test]
    fn what_cannot_be_read_is_ignored() {
        assert_eq!(feed(&["pas du json", r#"{"type":"ping"}"#, r#"{"type":"content_block_stop","index":0}"#]).0, vec![]);
    }

    #[test]
    fn an_api_error_becomes_a_sentence_the_author_can_act_on() {
        assert_eq!(describe_api_error(401, r#"{"error":{"message":"invalid x-api-key"}}"#), "La clé d'API est refusée : vérifiez-la.");
        assert!(describe_api_error(429, "{}").contains("Limite d'utilisation"));
        assert!(describe_api_error(529, "").contains("indisponible"));
        assert!(describe_api_error(400, r#"{"error":{"message":"max_tokens too large"}}"#).ends_with("(max_tokens too large)"));
    }
}
