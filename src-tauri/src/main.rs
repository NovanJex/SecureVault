#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use securevault_core::{
    self as core, ApplyResolutionsResult, MergeConflict, MergeResult, TotpResponse,
    VaultBackupInfo, WebDavDownload, WebDavStat,
};
use std::collections::HashMap;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|e| format!("ERR_DATA_DIR_RESOLVE: {}", e))
}

fn app_config_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map_err(|e| format!("ERR_CONFIG_DIR: {}", e))
}

#[tauri::command]
async fn derive_master_key(
    password: String,
    salt_b64: String,
    kdf: Option<String>,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        core::derive_master_key(&password, &salt_b64, kdf.as_deref())
    })
    .await
    .map_err(|e| format!("ERR_KDF: {}", e))?
}

#[tauri::command]
async fn encrypt_vault(plaintext: String, key_b64: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || core::encrypt_vault(&plaintext, &key_b64))
        .await
        .map_err(|e| format!("ERR_CRYPTO: {}", e))?
}

#[tauri::command]
async fn decrypt_vault(ciphertext_b64: String, key_b64: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || core::decrypt_vault(&ciphertext_b64, &key_b64))
        .await
        .map_err(|e| format!("ERR_CRYPTO: {}", e))?
}

#[tauri::command]
async fn save_vault_file(app: AppHandle, ciphertext_b64: String) -> Result<(), String> {
    let dir = app_data_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || core::save_vault_file(&dir, &ciphertext_b64))
        .await
        .map_err(|e| format!("ERR_STORAGE_WRITE: {}", e))?
}

#[tauri::command]
async fn load_vault_file(app: AppHandle) -> Result<String, String> {
    let dir = app_data_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || core::load_vault_file(&dir))
        .await
        .map_err(|e| format!("ERR_STORAGE_READ: {}", e))?
}

#[tauri::command]
async fn save_vault_base_file(app: AppHandle, ciphertext_b64: String) -> Result<(), String> {
    let dir = app_data_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || core::save_vault_base_file(&dir, &ciphertext_b64))
        .await
        .map_err(|e| format!("ERR_STORAGE_WRITE: {}", e))?
}

#[tauri::command]
async fn load_vault_base_file(app: AppHandle) -> Result<String, String> {
    let dir = app_data_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || core::load_vault_base_file(&dir))
        .await
        .map_err(|e| format!("ERR_STORAGE_READ: {}", e))?
}

#[tauri::command]
fn clear_vault_base_file(app: AppHandle) -> Result<(), String> {
    let dir = app_data_dir(&app)?;
    core::clear_vault_base_file(&dir)
}

#[tauri::command]
async fn merge_vaults(
    local_json: String,
    remote_json: String,
    base_json: Option<String>,
    now_iso: Option<String>,
) -> Result<MergeResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        core::merge_vaults(
            &local_json,
            &remote_json,
            base_json.as_deref(),
            now_iso.as_deref(),
        )
    })
    .await
    .map_err(|e| format!("ERR_MERGE: {}", e))?
}

#[tauri::command]
async fn apply_merge_resolutions(
    merged_json: String,
    conflicts: Vec<MergeConflict>,
    choices: HashMap<String, String>,
    now_iso: Option<String>,
) -> Result<ApplyResolutionsResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        core::apply_merge_resolutions(&merged_json, &conflicts, &choices, now_iso.as_deref())
    })
    .await
    .map_err(|e| format!("ERR_MERGE: {}", e))?
}

#[tauri::command]
fn write_export_file(path: String, content: String) -> Result<(), String> {
    core::write_export_file(std::path::Path::new(&path), &content)
}

#[tauri::command]
fn read_export_file(path: String) -> Result<String, String> {
    core::read_export_file(std::path::Path::new(&path))
}

#[tauri::command]
fn compute_sha256(content: String) -> String {
    core::compute_sha256(&content)
}

#[tauri::command]
fn write_binary_file(path: String, data_b64: String) -> Result<(), String> {
    core::write_binary_file(std::path::Path::new(&path), &data_b64)
}

#[tauri::command]
fn generate_totp(secret: String) -> Result<TotpResponse, String> {
    core::generate_totp(&secret)
}

#[tauri::command]
async fn export_kdbx(path: String, items_json: String, password: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        core::export_kdbx(std::path::Path::new(&path), &items_json, &password)
    })
    .await
    .map_err(|e| format!("ERR_KDBX_SAVE: {}", e))?
}

#[tauri::command]
async fn import_kdbx(path: String, password: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        core::import_kdbx(std::path::Path::new(&path), &password)
    })
    .await
    .map_err(|e| format!("ERR_KDBX_DECRYPT: {}", e))?
}

#[tauri::command]
fn list_vault_backups(app: AppHandle) -> Result<Vec<VaultBackupInfo>, String> {
    let dir = app_data_dir(&app)?;
    core::list_vault_backups(&dir)
}

#[tauri::command]
async fn restore_vault_backup(app: AppHandle, name: String) -> Result<(), String> {
    let dir = app_data_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || core::restore_vault_backup(&dir, &name))
        .await
        .map_err(|e| format!("ERR_MIGRATE: {}", e))?
}

#[tauri::command]
async fn webdav_test(url: String, username: String, password: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || core::webdav_test(&url, &username, &password))
        .await
        .map_err(|e| format!("ERR_WEBDAV_NET: {}", e))?
}

#[tauri::command]
async fn webdav_stat(url: String, username: String, password: String) -> Result<WebDavStat, String> {
    tauri::async_runtime::spawn_blocking(move || core::webdav_stat(&url, &username, &password))
        .await
        .map_err(|e| format!("ERR_WEBDAV_NET: {}", e))?
}

#[tauri::command]
async fn webdav_upload(
    app: AppHandle,
    url: String,
    username: String,
    password: String,
) -> Result<WebDavStat, String> {
    let dir = app_data_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        core::webdav_upload(&dir, &url, &username, &password)
    })
    .await
    .map_err(|e| format!("ERR_WEBDAV_NET: {}", e))?
}

#[tauri::command]
async fn webdav_download(
    url: String,
    username: String,
    password: String,
) -> Result<WebDavDownload, String> {
    tauri::async_runtime::spawn_blocking(move || core::webdav_download(&url, &username, &password))
        .await
        .map_err(|e| format!("ERR_WEBDAV_NET: {}", e))?
}

#[tauri::command]
fn get_webdav_config(app: AppHandle) -> Result<Option<serde_json::Value>, String> {
    let dir = app_config_dir(&app)?;
    core::get_webdav_config(&dir)
}

#[tauri::command]
fn save_webdav_config(
    app: AppHandle,
    url: String,
    username: String,
    password_enc: String,
) -> Result<(), String> {
    let dir = app_config_dir(&app)?;
    core::save_webdav_config(&dir, &url, &username, &password_enc)
}

#[tauri::command]
fn clear_webdav_config(app: AppHandle) -> Result<(), String> {
    let dir = app_config_dir(&app)?;
    core::clear_webdav_config(&dir)
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let window = app.get_webview_window("main").unwrap();
            window.show().unwrap();
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            derive_master_key,
            encrypt_vault,
            decrypt_vault,
            save_vault_file,
            load_vault_file,
            save_vault_base_file,
            load_vault_base_file,
            clear_vault_base_file,
            merge_vaults,
            apply_merge_resolutions,
            list_vault_backups,
            restore_vault_backup,
            webdav_test,
            webdav_stat,
            webdav_upload,
            webdav_download,
            get_webdav_config,
            save_webdav_config,
            clear_webdav_config,
            write_export_file,
            read_export_file,
            compute_sha256,
            write_binary_file,
            generate_totp,
            export_kdbx,
            import_kdbx
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
