use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use argon2::{Algorithm::Argon2id, Argon2, Params, Version};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use pbkdf2::pbkdf2_hmac;
use sha2::Sha256;
use std::ffi::{CStr, CString};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::os::raw::c_char;
use std::path::{Path, PathBuf};
use zeroize::Zeroizing;

pub mod merge;
pub use merge::{
    apply_merge_resolutions, merge_vaults, ApplyResolutionsResult, ConflictKind, MergeConflict,
    MergeResult, MergeStats,
};

/// Unix 平台收紧敏感文件权限为仅当前用户可读写（0600）
fn restrict_file_permissions(path: &Path) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    }
    #[cfg(not(unix))]
    {
        let _ = path;
    }
}

/// 原子写入：独立临时文件（0600）→ 写入 → sync_all → 原子重命名
fn atomic_write_bytes(target_path: &Path, bytes: &[u8]) -> Result<(), String> {
    let rand_suffix: u32 = rand::random();
    let stem = target_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("vault");
    let tmp_name = format!(".{}.{}-{:08x}.tmp", stem, std::process::id(), rand_suffix);
    let tmp_path = target_path
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join(tmp_name);

    let write_res = (|| -> Result<(), String> {
        let mut file = File::create(&tmp_path).map_err(|e| format!("ERR_TMP_CREATE: {}", e))?;
        restrict_file_permissions(&tmp_path);
        file.write_all(bytes)
            .map_err(|e| format!("ERR_TMP_WRITE: {}", e))?;
        file.flush().map_err(|e| format!("ERR_FLUSH: {}", e))?;
        file.sync_all().map_err(|e| format!("ERR_FLUSH: {}", e))?;
        Ok(())
    })();
    if let Err(e) = write_res {
        let _ = fs::remove_file(&tmp_path);
        return Err(e);
    }

    if let Err(e) = fs::rename(&tmp_path, target_path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("ERR_RENAME: {}", e));
    }
    restrict_file_permissions(target_path);
    Ok(())
}

// ============================================================
// 1. 核心密码学（Argon2id / PBKDF2-SHA256 + AES-256-GCM）
// ============================================================

pub fn derive_master_key(password: &str, salt_b64: &str, kdf: Option<&str>) -> Result<String, String> {
    let salt = BASE64
        .decode(salt_b64)
        .map_err(|e| format!("ERR_SALT_B64: {}", e))?;

    let mut key = Zeroizing::new([0u8; 32]); // 256-bit key，Drop 时自动清零

    match kdf {
        Some("pbkdf2") => {
            pbkdf2_hmac::<Sha256>(password.as_bytes(), &salt, 100_000, &mut *key);
        }
        _ => {
            let argon2 = Argon2::new(
                Argon2id,
                Version::V0x13,
                Params::new(65_536, 4, 4, Some(Params::DEFAULT_OUTPUT_LEN))
                    .map_err(|e| format!("ERR_KDF: {}", e))?,
            );
            argon2
                .hash_password_into(password.as_bytes(), &salt, &mut *key)
                .map_err(|e| format!("ERR_KDF: {}", e))?;
        }
    }

    Ok(BASE64.encode(&*key))
}

pub fn encrypt_vault(plaintext: &str, key_b64: &str) -> Result<String, String> {
    let key_bytes = Zeroizing::new(
        BASE64
            .decode(key_b64)
            .map_err(|e| format!("ERR_KEY_DECODE: {}", e))?,
    );

    if key_bytes.len() != 32 {
        return Err("ERR_KEY_SIZE: must be 32 bytes (256-bit)".into());
    }

    let key = aes_gcm::Key::<Aes256Gcm>::from_slice(&key_bytes);
    let cipher = Aes256Gcm::new(key);

    use rand::RngCore;
    let mut nonce_bytes = [0u8; 12];
    rand::thread_rng().fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_bytes())
        .map_err(|e| format!("ERR_ENCRYPT: {}", e))?;

    let mut packed = Vec::with_capacity(12 + ciphertext.len());
    packed.extend_from_slice(&nonce_bytes);
    packed.extend_from_slice(&ciphertext);

    Ok(BASE64.encode(packed))
}

pub fn decrypt_vault(ciphertext_b64: &str, key_b64: &str) -> Result<String, String> {
    let key_bytes = Zeroizing::new(
        BASE64
            .decode(key_b64)
            .map_err(|e| format!("ERR_KEY_DECODE: {}", e))?,
    );

    let packed_bytes = BASE64
        .decode(ciphertext_b64)
        .map_err(|e| format!("ERR_CIPHERTEXT_B64: {}", e))?;

    if key_bytes.len() != 32 {
        return Err("ERR_KEY_SIZE".into());
    }
    if packed_bytes.len() < 12 {
        return Err("ERR_CIPHERTEXT_SHORT".into());
    }

    let key = aes_gcm::Key::<Aes256Gcm>::from_slice(&key_bytes);
    let cipher = Aes256Gcm::new(key);

    let nonce_bytes = &packed_bytes[..12];
    let encrypted_data = &packed_bytes[12..];
    let nonce = Nonce::from_slice(nonce_bytes);

    let decrypted_bytes = Zeroizing::new(
        cipher
            .decrypt(nonce, encrypted_data)
            .map_err(|e| format!("ERR_DECRYPT: {}", e))?,
    );

    String::from_utf8(decrypted_bytes.to_vec()).map_err(|e| format!("ERR_UTF8: {}", e))
}

// ============================================================
// 2. 配置文件与安全存储（原子写入 + 本地备份轮转）
// ============================================================

fn config_file_path(config_dir: &Path) -> Result<PathBuf, String> {
    if !config_dir.exists() {
        fs::create_dir_all(config_dir).map_err(|e| format!("ERR_CONFIG_DIR: {}", e))?;
    }
    Ok(config_dir.join("config.json"))
}

fn read_config(config_dir: &Path) -> serde_json::Value {
    match config_file_path(config_dir) {
        Ok(p) if p.exists() => fs::read_to_string(&p)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_else(|| serde_json::json!({})),
        _ => serde_json::json!({}),
    }
}

pub fn get_vault_path(data_dir: &Path) -> Result<PathBuf, String> {
    if !data_dir.exists() {
        fs::create_dir_all(data_dir).map_err(|e| format!("ERR_DATA_DIR_CREATE: {}", e))?;
    }
    Ok(data_dir.join("vault.enc"))
}

pub fn save_vault_file(data_dir: &Path, ciphertext_b64: &str) -> Result<(), String> {
    let file_path = get_vault_path(data_dir)?;
    backup_vault_if_due(data_dir, &file_path, false);
    atomic_write_bytes(&file_path, ciphertext_b64.as_bytes())
}

pub fn load_vault_file(data_dir: &Path) -> Result<String, String> {
    let file_path = get_vault_path(data_dir)?;
    if !file_path.exists() {
        return Ok(String::new());
    }

    let mut file = File::open(file_path).map_err(|e| format!("ERR_STORAGE_OPEN: {}", e))?;
    let mut contents = String::new();
    file.read_to_string(&mut contents)
        .map_err(|e| format!("ERR_STORAGE_READ: {}", e))?;

    Ok(contents)
}

pub fn get_vault_base_path(data_dir: &Path) -> Result<PathBuf, String> {
    if !data_dir.exists() {
        fs::create_dir_all(data_dir).map_err(|e| format!("ERR_DATA_DIR_CREATE: {}", e))?;
    }
    Ok(data_dir.join("vault.base.enc"))
}

pub fn save_vault_base_file(data_dir: &Path, ciphertext_b64: &str) -> Result<(), String> {
    let file_path = get_vault_base_path(data_dir)?;
    atomic_write_bytes(&file_path, ciphertext_b64.as_bytes())
}

pub fn load_vault_base_file(data_dir: &Path) -> Result<String, String> {
    let file_path = get_vault_base_path(data_dir)?;
    if !file_path.exists() {
        return Ok(String::new());
    }
    let mut file = File::open(file_path).map_err(|e| format!("ERR_STORAGE_OPEN: {}", e))?;
    let mut contents = String::new();
    file.read_to_string(&mut contents)
        .map_err(|e| format!("ERR_STORAGE_READ: {}", e))?;
    Ok(contents)
}

pub fn clear_vault_base_file(data_dir: &Path) -> Result<(), String> {
    let file_path = get_vault_base_path(data_dir)?;
    if file_path.exists() {
        fs::remove_file(&file_path).map_err(|e| format!("ERR_STORAGE_REMOVE: {}", e))?;
    }
    Ok(())
}

pub fn write_export_file(path: &Path, content: &str) -> Result<(), String> {
    fs::write(path, content).map_err(|e| format!("ERR_EXPORT_WRITE: {}", e))?;
    restrict_file_permissions(path);
    Ok(())
}

pub fn decode_text_bytes(bytes: &[u8]) -> String {
    if let Ok(s) = std::str::from_utf8(bytes) {
        return s.to_string();
    }
    let (cow, _, had_errors) = encoding_rs::GBK.decode(bytes);
    if !had_errors {
        return cow.into_owned();
    }
    let (cow, _, had_errors) = encoding_rs::UTF_16LE.decode(bytes);
    if !had_errors {
        return cow.into_owned();
    }
    String::from_utf8_lossy(bytes).into_owned()
}

pub fn read_export_file(path: &Path) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|e| format!("ERR_IMPORT_READ: {}", e))?;
    Ok(decode_text_bytes(&bytes))
}

pub fn compute_sha256(content: &str) -> String {
    use sha2::Digest;
    let mut hasher = Sha256::new();
    hasher.update(content.as_bytes());
    format!("{:x}", hasher.finalize())
}

pub fn write_binary_file(path: &Path, data_b64: &str) -> Result<(), String> {
    let bytes = BASE64
        .decode(data_b64)
        .map_err(|e| format!("ERR_B64_DECODE: {}", e))?;
    fs::write(path, &bytes).map_err(|e| format!("ERR_BIN_WRITE: {}", e))?;
    restrict_file_permissions(path);
    Ok(())
}

// ============================================================
// 3. TOTP 两步验证码（RFC 6238 + Steam Guard）
// ============================================================

#[derive(serde::Serialize, serde::Deserialize, Debug, Clone)]
pub struct TotpResponse {
    pub code: String,
    pub remaining: u64,
}

pub fn url_encode(s: &str) -> String {
    s.bytes()
        .map(|b| {
            if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
                (b as char).to_string()
            } else {
                format!("%{:02X}", b)
            }
        })
        .collect()
}

pub fn normalize_totp_secret(secret: &str) -> String {
    secret
        .chars()
        .filter(|c| !c.is_whitespace() && *c != '-')
        .collect::<String>()
        .to_uppercase()
        .trim_end_matches('=')
        .to_string()
}

const STEAM_CHARS: &[u8; 26] = b"23456789BCDFGHJKMNPQRTVWXY";

fn generate_steam_code_from_hmac(hmac: &[u8]) -> Result<String, String> {
    if hmac.len() < 20 {
        return Err("ERR_TOTP_GEN: invalid hmac length".to_string());
    }
    let offset = (hmac[19] & 0x0f) as usize;
    let mut full_code = ((hmac[offset] as u32 & 0x7f) << 24)
        | ((hmac[offset + 1] as u32 & 0xff) << 16)
        | ((hmac[offset + 2] as u32 & 0xff) << 8)
        | (hmac[offset + 3] as u32 & 0xff);
    let mut out = String::with_capacity(5);
    for _ in 0..5 {
        out.push(STEAM_CHARS[(full_code % 26) as usize] as char);
        full_code /= 26;
    }
    Ok(out)
}

pub fn generate_totp(secret: &str) -> Result<TotpResponse, String> {
    use totp_rs::{Algorithm, Secret, TOTP};

    let trimmed = secret.trim();
    let (is_steam, raw_secret) =
        if trimmed.get(..8).is_some_and(|p| p.eq_ignore_ascii_case("steam://")) {
            (true, &trimmed[8..])
        } else {
            (false, trimmed)
        };
    let normalized = normalize_totp_secret(raw_secret);
    if normalized.is_empty() {
        return Err("ERR_TOTP_EMPTY".to_string());
    }
    let secret = Secret::Encoded(normalized);
    let bytes = secret
        .to_bytes()
        .map_err(|e| format!("ERR_TOTP_KEY: {}", e))?;
    let totp = TOTP::new_unchecked(Algorithm::SHA1, 6, 0, 30, bytes);
    if is_steam {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_err(|e| format!("ERR_TOTP_GEN: {}", e))?
            .as_secs();
        let hmac = totp.sign(now);
        let code = generate_steam_code_from_hmac(&hmac)?;
        let remaining = 30 - (now % 30);
        return Ok(TotpResponse { code, remaining });
    }
    let code = totp
        .generate_current()
        .map_err(|e| format!("ERR_TOTP_GEN: {}", e))?;
    let remaining = totp.ttl().unwrap_or(0);

    Ok(TotpResponse { code, remaining })
}

// ============================================================
// 4. KeePass KDBX 导入导出
// ============================================================

fn parse_iso_dt(s: &str) -> Option<chrono::NaiveDateTime> {
    let trimmed = s.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(trimmed) {
        return Some(dt.naive_utc());
    }
    let core: String = trimmed.chars().take(19).collect();
    chrono::NaiveDateTime::parse_from_str(&core, "%Y-%m-%dT%H:%M:%S")
        .or_else(|_| chrono::NaiveDateTime::parse_from_str(&core, "%Y-%m-%d %H:%M:%S"))
        .or_else(|_| chrono::NaiveDateTime::parse_from_str(&core, "%Y-%m-%dT%H:%M"))
        .or_else(|_| chrono::NaiveDateTime::parse_from_str(&core, "%Y-%m-%d %H:%M"))
        .ok()
}

pub fn export_kdbx(path: &Path, items_json: &str, password: &str) -> Result<(), String> {
    use keepass::config::{DatabaseConfig, DatabaseVersion, KdfConfig};
    use keepass::db::{Database, Entry, Group, History, Value};
    use keepass::DatabaseKey;
    use secstr::SecStr;

    let data: serde_json::Value =
        serde_json::from_str(items_json).map_err(|e| format!("ERR_CRED_PARSE: {}", e))?;
    let items = data
        .get("items")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let default_version = match DatabaseConfig::default().kdf_config {
        KdfConfig::Argon2 { version, .. } | KdfConfig::Argon2id { version, .. } => version,
        KdfConfig::Aes { .. } => unreachable!("默认 KDF 为 Argon2"),
    };
    let config = DatabaseConfig {
        version: DatabaseVersion::KDB4(1),
        kdf_config: KdfConfig::Argon2id {
            iterations: 4,
            // keepass::KdfConfig::Argon2id.memory 单位为字节（64 MiB）
            memory: 64 * 1024 * 1024,
            parallelism: 4,
            version: default_version,
        },
        ..DatabaseConfig::default()
    };

    let mut db = Database::new(config);
    db.meta.database_name = Some("SecureVault 保险箱".to_string());

    let get_str = |item: &serde_json::Value, key: &str| -> String {
        item.get(key)
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string()
    };

    let mut folders: Vec<String> = Vec::new();
    for item in &items {
        if !get_str(item, "deletedAt").is_empty() {
            continue;
        }
        let f = get_str(item, "folder");
        let folder = if f.is_empty() {
            "KeePass 导出".to_string()
        } else {
            f
        };
        if !folders.contains(&folder) {
            folders.push(folder);
        }
    }

    for folder in folders {
        let mut group = Group::new(&folder);
        for item in &items {
            if !get_str(item, "deletedAt").is_empty() {
                continue;
            }

            let f = get_str(item, "folder");
            let item_folder = if f.is_empty() {
                "KeePass 导出".to_string()
            } else {
                f
            };
            if item_folder != folder {
                continue;
            }

            let mut entry = Entry::new();
            entry
                .fields
                .insert("Title".into(), Value::Unprotected(get_str(item, "title")));
            entry.fields.insert(
                "UserName".into(),
                Value::Unprotected(get_str(item, "username")),
            );
            entry.fields.insert(
                "Password".into(),
                Value::Protected(SecStr::from(get_str(item, "password"))),
            );
            entry
                .fields
                .insert("URL".into(), Value::Unprotected(get_str(item, "url")));
            entry
                .fields
                .insert("Notes".into(), Value::Unprotected(get_str(item, "notes")));

            let item_type = get_str(item, "type");
            if !item_type.is_empty() {
                entry.fields.insert(
                    "SecureVaultType".into(),
                    Value::Unprotected(item_type.clone()),
                );
            }
            if item_type == "card" {
                let cn = get_str(item, "cardName");
                if !cn.is_empty() {
                    entry.fields.insert("持卡人".into(), Value::Unprotected(cn));
                }
                entry.fields.insert(
                    "卡号".into(),
                    Value::Unprotected(get_str(item, "cardNumber")),
                );
                entry.fields.insert(
                    "有效期".into(),
                    Value::Unprotected(get_str(item, "cardExpiry")),
                );
                entry.fields.insert(
                    "CVV".into(),
                    Value::Protected(SecStr::from(get_str(item, "cardCvv"))),
                );
            } else if item_type == "identity" {
                let i_name = get_str(item, "identityName");
                let i_email = get_str(item, "identityEmail");
                let i_phone = get_str(item, "identityPhone");
                let i_addr = get_str(item, "identityAddress");
                if !i_name.is_empty() {
                    entry.fields.insert("姓名".into(), Value::Unprotected(i_name));
                }
                if !i_email.is_empty() {
                    entry
                        .fields
                        .insert("邮箱".into(), Value::Unprotected(i_email));
                }
                if !i_phone.is_empty() {
                    entry
                        .fields
                        .insert("电话".into(), Value::Unprotected(i_phone));
                }
                if !i_addr.is_empty() {
                    entry
                        .fields
                        .insert("地址".into(), Value::Unprotected(i_addr));
                }
            }
            if item
                .get("isFavorite")
                .and_then(|v| v.as_bool())
                .unwrap_or(false)
            {
                entry
                    .fields
                    .insert("SecureVaultFavorite".into(), Value::Unprotected("1".into()));
            }
            const RESERVED: [&str; 16] = [
                "Title",
                "UserName",
                "Password",
                "URL",
                "Notes",
                "SecureVaultFavorite",
                "SecureVaultType",
                "otp",
                "持卡人",
                "卡号",
                "有效期",
                "CVV",
                "姓名",
                "邮箱",
                "电话",
                "地址",
            ];
            if let Some(custom) = item.get("customFields").and_then(|v| v.as_object()) {
                for (k, v) in custom {
                    if RESERVED.contains(&k.as_str()) {
                        continue;
                    }
                    if let Some(s) = v.as_str() {
                        entry
                            .fields
                            .insert(k.clone(), Value::Unprotected(s.to_string()));
                    }
                }
            }
            let raw_otp = get_str(item, "otpSecret");
            let trimmed_otp = raw_otp.trim();
            if !trimmed_otp.is_empty() {
                let otp_url = if trimmed_otp
                    .get(..10)
                    .is_some_and(|p| p.eq_ignore_ascii_case("otpauth://"))
                {
                    Some(trimmed_otp.to_string())
                } else {
                    let is_steam = trimmed_otp
                        .get(..8)
                        .is_some_and(|p| p.eq_ignore_ascii_case("steam://"));
                    let otp_norm = normalize_totp_secret(if is_steam {
                        &trimmed_otp[8..]
                    } else {
                        trimmed_otp
                    });
                    if otp_norm.is_empty() {
                        None
                    } else if is_steam {
                        Some(format!(
                            "otpauth://totp/{}?secret={}&digits=5&period=30&encoder=steam&issuer=Steam",
                            url_encode(&get_str(item, "title")),
                            otp_norm
                        ))
                    } else {
                        Some(format!(
                            "otpauth://totp/{}?secret={}&issuer=SecureVault",
                            url_encode(&get_str(item, "title")),
                            otp_norm
                        ))
                    }
                };
                if let Some(otp_url) = otp_url {
                    entry
                        .fields
                        .insert("otp".into(), Value::Protected(SecStr::from(otp_url)));
                }
            }
            let expires = get_str(item, "expiresAt");
            if !expires.is_empty() {
                if let Ok(dt) = chrono::NaiveDateTime::parse_from_str(
                    &format!("{}T00:00:00", expires),
                    "%Y-%m-%dT%H:%M:%S",
                ) {
                    entry.times.expires = true;
                    entry.times.set_expiry(dt);
                }
            }
            if let Some(hist) = item.get("passwordHistory").and_then(|v| v.as_array()) {
                if !hist.is_empty() {
                    let mut h = History::default();
                    for rec in hist.iter().rev() {
                        let pw = rec.get("password").and_then(|v| v.as_str()).unwrap_or("");
                        if pw.is_empty() {
                            continue;
                        }
                        let ts = rec.get("changedAt").and_then(|v| v.as_str()).unwrap_or("");
                        let mut old_entry = Entry::new();
                        old_entry
                            .fields
                            .insert("Title".into(), Value::Unprotected(get_str(item, "title")));
                        old_entry.fields.insert(
                            "UserName".into(),
                            Value::Unprotected(get_str(item, "username")),
                        );
                        old_entry.fields.insert(
                            "Password".into(),
                            Value::Protected(SecStr::from(pw)),
                        );
                        old_entry
                            .fields
                            .insert("URL".into(), Value::Unprotected(get_str(item, "url")));
                        old_entry
                            .fields
                            .insert("Notes".into(), Value::Unprotected(get_str(item, "notes")));
                        if let Some(dt) = parse_iso_dt(ts) {
                            old_entry.times.set_last_modification(dt);
                        }
                        h.add_entry(old_entry);
                    }
                    entry.history = Some(h);
                }
            }
            if let Some(dt) = parse_iso_dt(&get_str(item, "lastUsedAt")) {
                entry.times.set_last_access(dt);
            }
            group.add_child(entry);
        }
        db.root.add_child(group);
    }

    let key = DatabaseKey::new().with_password(password);
    let mut file = File::create(path).map_err(|e| format!("ERR_KDBX_CREATE: {}", e))?;
    db.save(&mut file, key)
        .map_err(|e| format!("ERR_KDBX_SAVE: {}", e))?;
    restrict_file_permissions(path);

    Ok(())
}

pub fn import_kdbx(path: &Path, password: &str) -> Result<String, String> {
    use keepass::db::{Database, Group, Value};
    use keepass::DatabaseKey;
    use std::collections::BTreeSet;

    let key = DatabaseKey::new().with_password(password);
    let mut file = File::open(path).map_err(|e| format!("ERR_KDBX_OPEN: {}", e))?;
    let db = Database::open(&mut file, key).map_err(|e| format!("ERR_KDBX_DECRYPT: {}", e))?;

    let mut items: Vec<serde_json::Value> = Vec::new();
    let mut folder_set: BTreeSet<String> = BTreeSet::new();

    fn get_field(fields: &std::collections::HashMap<String, Value>, key: &str) -> String {
        match fields.get(key) {
            Some(Value::Unprotected(s)) => s.clone(),
            Some(Value::Protected(b)) => String::from_utf8_lossy(b.unsecure()).into_owned(),
            Some(Value::Bytes(b)) => String::from_utf8_lossy(b).into_owned(),
            None => String::new(),
        }
    }

    fn walk(
        group: &Group,
        prefix: &str,
        items: &mut Vec<serde_json::Value>,
        folder_set: &mut BTreeSet<String>,
    ) {
        let is_root = prefix.is_empty() && group.name == "Root";
        let path = if is_root {
            String::new()
        } else if prefix.is_empty() {
            group.name.clone()
        } else {
            format!("{}/{}", prefix, group.name)
        };

        for entry in group.entries() {
            let fields = &entry.fields;
            let custom: serde_json::Map<String, serde_json::Value> = fields
                .iter()
                .filter(|(k, _)| {
                    !["Title", "UserName", "Password", "URL", "Notes", "SecureVaultFavorite"]
                        .contains(&k.as_str())
                })
                .map(|(k, v)| {
                    let s = match v {
                        Value::Unprotected(s) => s.clone(),
                        Value::Protected(b) => String::from_utf8_lossy(b.unsecure()).into_owned(),
                        Value::Bytes(b) => String::from_utf8_lossy(b).into_owned(),
                    };
                    (k.clone(), serde_json::Value::String(s))
                })
                .collect();

            let folder = if path.is_empty() {
                "KeePass 导入".to_string()
            } else {
                path.clone()
            };
            folder_set.insert(folder.clone());

            let expires_at = if entry.times.expires {
                entry
                    .times
                    .get_expiry()
                    .map(|dt| dt.format("%Y-%m-%d").to_string())
                    .unwrap_or_default()
            } else {
                String::new()
            };

            let mut pw_hist: Vec<serde_json::Value> = Vec::new();
            if let Some(h) = &entry.history {
                // keepass::History::add_entry 按最新在前存储，正向遍历即可保留最新 5 条
                for he in h.get_entries() {
                    let pw = get_field(&he.fields, "Password");
                    if pw.is_empty() {
                        continue;
                    }
                    let ts = he
                        .times
                        .get_last_modification()
                        .map(|dt| dt.format("%Y-%m-%dT%H:%M:%SZ").to_string())
                        .unwrap_or_default();
                    pw_hist.push(serde_json::json!({ "password": pw, "changedAt": ts }));
                    if pw_hist.len() >= 5 {
                        break;
                    }
                }
            }
            let last_used = entry
                .times
                .get_last_access()
                .map(|dt| dt.format("%Y-%m-%dT%H:%M:%SZ").to_string())
                .unwrap_or_default();

            items.push(serde_json::json!({
                "title": get_field(fields, "Title"),
                "username": get_field(fields, "UserName"),
                "password": get_field(fields, "Password"),
                "url": get_field(fields, "URL"),
                "notes": get_field(fields, "Notes"),
                "folder": folder,
                "favorite": get_field(fields, "SecureVaultFavorite") == "1",
                "expiresAt": expires_at,
                "custom": serde_json::Value::Object(custom),
                "passwordHistory": pw_hist,
                "lastUsedAt": last_used,
            }));
        }

        for sub in group.groups() {
            walk(sub, &path, items, folder_set);
        }
    }

    walk(&db.root, "", &mut items, &mut folder_set);

    Ok(serde_json::json!({
        "items": items,
        "folders": folder_set.iter().cloned().collect::<Vec<_>>(),
    })
    .to_string())
}

// ============================================================
// 5. 本地备份轮转
// ============================================================

const BACKUP_INTERVAL_SECS: u64 = 10 * 60;
const BACKUP_KEEP: usize = 5;

fn backups_dir(data_dir: &Path) -> Result<PathBuf, String> {
    let b = data_dir.join("backups");
    if !b.exists() {
        fs::create_dir_all(&b).map_err(|e| format!("ERR_DATA_DIR_CREATE: {}", e))?;
    }
    Ok(b)
}

fn backup_vault_if_due(data_dir: &Path, vault_path: &Path, force: bool) {
    if !vault_path.exists() {
        return;
    }
    let Ok(bdir) = backups_dir(data_dir) else {
        return;
    };

    if !force {
        let newest = fs::read_dir(&bdir).ok().and_then(|rd| {
            rd.filter_map(|e| e.ok())
                .filter_map(|e| e.metadata().ok().and_then(|m| m.modified().ok()))
                .max()
        });
        if let Some(t) = newest {
            if let Ok(elapsed) = std::time::SystemTime::now().duration_since(t) {
                if elapsed.as_secs() < BACKUP_INTERVAL_SECS {
                    return;
                }
            }
        }
    }

    let ts = chrono::Local::now().format("%Y%m%d-%H%M%S-%3f").to_string();
    let dest = bdir.join(format!("vault-{}.enc", ts));
    let Ok(bytes) = fs::read(vault_path) else {
        return;
    };
    if atomic_write_bytes(&dest, &bytes).is_err() {
        return;
    }
    prune_backups(&bdir);
}

fn prune_backups(bdir: &Path) {
    if let Ok(rd) = fs::read_dir(bdir) {
        let mut entries: Vec<PathBuf> = rd
            .filter_map(|e| e.ok())
            .map(|e| e.path())
            .filter(|p| {
                p.file_name()
                    .and_then(|n| n.to_str())
                    .map(|n| n.starts_with("vault-") && n.ends_with(".enc"))
                    .unwrap_or(false)
            })
            .collect();
        entries.sort();
        while entries.len() > BACKUP_KEEP {
            let oldest = entries.remove(0);
            let _ = fs::remove_file(oldest);
        }
    }
}

#[derive(serde::Serialize, serde::Deserialize, Debug, Clone)]
pub struct VaultBackupInfo {
    pub name: String,
    pub size: u64,
    pub modified: Option<String>,
}

pub fn list_vault_backups(data_dir: &Path) -> Result<Vec<VaultBackupInfo>, String> {
    let bdir = backups_dir(data_dir)?;
    let mut out = Vec::new();
    if let Ok(rd) = fs::read_dir(&bdir) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().into_owned();
            if !name.starts_with("vault-") || !name.ends_with(".enc") {
                continue;
            }
            let meta = e.metadata().ok();
            out.push(VaultBackupInfo {
                name,
                size: meta.as_ref().map(|m| m.len()).unwrap_or(0),
                modified: meta
                    .and_then(|m| m.modified().ok())
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|d| d.as_secs().to_string()),
            });
        }
    }
    out.sort_by(|a, b| b.name.cmp(&a.name));
    Ok(out)
}

pub fn restore_vault_backup(data_dir: &Path, name: &str) -> Result<(), String> {
    if !name.starts_with("vault-")
        || !name.ends_with(".enc")
        || name.contains('/')
        || name.contains('\\')
        || name.contains("..")
    {
        return Err("ERR_BACKUP_NAME: 备份文件名无效".to_string());
    }
    let bdir = backups_dir(data_dir)?;
    let src = bdir.join(name);
    if !src.exists() {
        return Err("ERR_BACKUP_NOT_FOUND: 备份文件不存在".to_string());
    }
    let vault_path = get_vault_path(data_dir)?;
    let backup_bytes = fs::read(&src).map_err(|e| format!("ERR_MIGRATE: {}", e))?;
    backup_vault_if_due(data_dir, &vault_path, true);
    atomic_write_bytes(&vault_path, &backup_bytes).map_err(|e| format!("ERR_MIGRATE: {}", e))?;
    Ok(())
}

// ============================================================
// 6. WebDAV 应用内同步（blocking reqwest + rustls-tls，跨平台零 OpenSSL）
// ============================================================

#[derive(serde::Serialize, serde::Deserialize, Debug, Clone)]
pub struct WebDavStat {
    pub exists: bool,
    pub size: u64,
    pub last_modified: Option<String>,
    pub etag: Option<String>,
}

#[derive(serde::Serialize, serde::Deserialize, Debug, Clone)]
pub struct WebDavDownload {
    pub content: String,
    pub stat: WebDavStat,
}

fn validate_webdav_url(url: &str) -> Result<reqwest::Url, String> {
    let u = url.trim();
    if u.is_empty() {
        return Err("ERR_WEBDAV_URL: 请填写服务器文件地址".to_string());
    }
    let parsed = reqwest::Url::parse(u)
        .map_err(|_| "ERR_WEBDAV_URL: 仅支持 https:// 服务器地址（本地测试除外）".to_string())?;
    let scheme = parsed.scheme();
    let host = parsed.host_str().unwrap_or("");
    if scheme == "https" && !host.is_empty() {
        return Ok(parsed);
    }
    if scheme == "http" && matches!(host, "localhost" | "127.0.0.1") {
        return Ok(parsed);
    }
    Err("ERR_WEBDAV_URL: 仅支持 https:// 服务器地址（本地测试除外）".to_string())
}

pub fn normalize_webdav_url(url: &str) -> Result<String, String> {
    let mut parsed = validate_webdav_url(url)?;
    let path = parsed.path().to_string();
    if path.is_empty() || path == "/" {
        parsed.set_path("/vault.enc");
        return Ok(parsed.to_string());
    }
    if path.ends_with('/') {
        parsed.set_path(&format!("{}vault.enc", path));
        return Ok(parsed.to_string());
    }
    let last_segment = path.rsplit('/').next().unwrap_or("");
    if last_segment.is_empty() || !last_segment.contains('.') || last_segment.contains('@') {
        parsed.set_path(&format!("{}/vault.enc", path));
    }
    Ok(parsed.to_string())
}

const WEBDAV_MAX_DOWNLOAD_BYTES: u64 = 50 * 1024 * 1024;

fn webdav_client() -> Result<&'static reqwest::blocking::Client, String> {
    static CLIENT: std::sync::OnceLock<Result<reqwest::blocking::Client, String>> =
        std::sync::OnceLock::new();
    let res = CLIENT.get_or_init(|| {
        let redirect_policy = reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 5 {
                return attempt.error("too many redirects");
            }
            let url = attempt.url();
            let host = url.host_str().unwrap_or("");
            let allowed = url.scheme() == "https"
                || (url.scheme() == "http" && matches!(host, "localhost" | "127.0.0.1"));
            if !allowed {
                return attempt.error("blocked non-HTTPS redirect");
            }
            attempt.follow()
        });
        reqwest::blocking::Client::builder()
            .timeout(std::time::Duration::from_secs(45))
            .redirect(redirect_policy)
            .build()
            .map_err(|e| format!("ERR_WEBDAV_CLIENT: {}", e))
    });
    res.as_ref().map_err(Clone::clone)
}

fn etag_of(headers: &reqwest::header::HeaderMap) -> Option<String> {
    headers
        .get(reqwest::header::ETAG)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim_matches('"').to_string())
}

fn last_modified_of(headers: &reqwest::header::HeaderMap) -> Option<String> {
    headers
        .get(reqwest::header::LAST_MODIFIED)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string())
}

fn map_webdav_status(code: u16, action: &str) -> String {
    if code == 401 || code == 403 {
        "ERR_WEBDAV_AUTH: 认证失败，请检查用户名与应用专用密码".to_string()
    } else {
        format!("ERR_WEBDAV_STATUS: {}失败，服务器返回 HTTP {}", action, code)
    }
}

pub fn webdav_test(url: &str, username: &str, password: &str) -> Result<String, String> {
    let normalized = normalize_webdav_url(url)?;
    let client = webdav_client()?;
    let resp = client
        .head(&normalized)
        .basic_auth(username, Some(password))
        .send()
        .map_err(|e| format!("ERR_WEBDAV_NET: {}", e))?;
    let code = resp.status().as_u16();
    match code {
        200..=299 => Ok(format!("HTTP {} · 文件已存在", code)),
        404 => Ok("HTTP 404 · 连接成功，服务器上尚无 vault.enc（首次同步将上传）".to_string()),
        401 | 403 => Err(map_webdav_status(code, "连接测试")),
        _ => Err(map_webdav_status(code, "连接测试")),
    }
}

pub fn webdav_stat(url: &str, username: &str, password: &str) -> Result<WebDavStat, String> {
    let normalized = normalize_webdav_url(url)?;
    let client = webdav_client()?;
    let resp = client
        .head(&normalized)
        .basic_auth(username, Some(password))
        .send()
        .map_err(|e| format!("ERR_WEBDAV_NET: {}", e))?;
    let code = resp.status().as_u16();
    if code == 404 {
        return Ok(WebDavStat {
            exists: false,
            size: 0,
            last_modified: None,
            etag: None,
        });
    }
    if !(200..=299).contains(&code) {
        return Err(map_webdav_status(code, "读取服务器状态"));
    }
    Ok(WebDavStat {
        exists: true,
        size: resp.content_length().unwrap_or(0),
        last_modified: last_modified_of(resp.headers()),
        etag: etag_of(resp.headers()),
    })
}

pub fn webdav_upload(
    data_dir: &Path,
    url: &str,
    username: &str,
    password: &str,
) -> Result<WebDavStat, String> {
    let normalized = normalize_webdav_url(url)?;
    let vault_path = get_vault_path(data_dir)?;
    if !vault_path.exists() {
        return Err("ERR_WEBDAV_EMPTY: 本地保险箱文件不存在，无法上传".to_string());
    }
    let content =
        fs::read_to_string(&vault_path).map_err(|e| format!("ERR_STORAGE_READ: {}", e))?;
    let uploaded_size = content.len() as u64;

    let client = webdav_client()?;
    let resp = client
        .put(&normalized)
        .basic_auth(username, Some(password))
        .header(reqwest::header::CONTENT_TYPE, "text/plain; charset=utf-8")
        .body(content)
        .send()
        .map_err(|e| format!("ERR_WEBDAV_NET: {}", e))?;
    let code = resp.status().as_u16();
    if !(200..=299).contains(&code) {
        return Err(map_webdav_status(code, "上传"));
    }
    let put_etag = etag_of(resp.headers());
    let put_last_mod = last_modified_of(resp.headers());
    if let Ok(stat_resp) = client
        .head(&normalized)
        .basic_auth(username, Some(password))
        .send()
    {
        if stat_resp.status().is_success() {
            return Ok(WebDavStat {
                exists: true,
                size: stat_resp.content_length().unwrap_or(uploaded_size),
                last_modified: last_modified_of(stat_resp.headers()).or(put_last_mod),
                etag: etag_of(stat_resp.headers()).or(put_etag),
            });
        }
    }
    Ok(WebDavStat {
        exists: true,
        size: uploaded_size,
        last_modified: put_last_mod,
        etag: put_etag,
    })
}

pub fn webdav_download(url: &str, username: &str, password: &str) -> Result<WebDavDownload, String> {
    let normalized = normalize_webdav_url(url)?;
    let client = webdav_client()?;
    let resp = client
        .get(&normalized)
        .basic_auth(username, Some(password))
        .send()
        .map_err(|e| format!("ERR_WEBDAV_NET: {}", e))?;
    let code = resp.status().as_u16();
    if code == 404 {
        return Err("ERR_WEBDAV_NOT_FOUND: 服务器上不存在 vault.enc".to_string());
    }
    if !(200..=299).contains(&code) {
        return Err(map_webdav_status(code, "下载"));
    }
    if let Some(len) = resp.content_length() {
        if len > WEBDAV_MAX_DOWNLOAD_BYTES {
            return Err("ERR_WEBDAV_READ: 云端文件体积超过安全上限".to_string());
        }
    }
    let stat = WebDavStat {
        exists: true,
        size: resp.content_length().unwrap_or(0),
        last_modified: last_modified_of(resp.headers()),
        etag: etag_of(resp.headers()),
    };
    let mut limited = resp.take(WEBDAV_MAX_DOWNLOAD_BYTES + 1);
    let mut buf = Vec::new();
    limited
        .read_to_end(&mut buf)
        .map_err(|e| format!("ERR_WEBDAV_READ: {}", e))?;
    if buf.len() as u64 > WEBDAV_MAX_DOWNLOAD_BYTES {
        return Err("ERR_WEBDAV_READ: 云端文件体积超过安全上限".to_string());
    }
    let content = String::from_utf8(buf).map_err(|e| format!("ERR_WEBDAV_READ: {}", e))?;
    Ok(WebDavDownload { content, stat })
}

pub fn get_webdav_config(config_dir: &Path) -> Result<Option<serde_json::Value>, String> {
    Ok(read_config(config_dir).get("webdav").cloned())
}

pub fn save_webdav_config(
    config_dir: &Path,
    url: &str,
    username: &str,
    password_enc: &str,
) -> Result<(), String> {
    let normalized = normalize_webdav_url(url)?;
    let cfg_path = config_file_path(config_dir)?;
    let mut cfg = read_config(config_dir);
    cfg["webdav"] = serde_json::json!({
        "url": normalized,
        "username": username,
        "passwordEnc": password_enc,
    });
    let serialized =
        serde_json::to_string_pretty(&cfg).map_err(|e| format!("ERR_CONFIG_SERIALIZE: {}", e))?;
    atomic_write_bytes(&cfg_path, serialized.as_bytes())
        .map_err(|e| format!("ERR_CONFIG_WRITE: {}", e))?;
    Ok(())
}

pub fn clear_webdav_config(config_dir: &Path) -> Result<(), String> {
    let cfg_path = config_file_path(config_dir)?;
    let mut cfg = read_config(config_dir);
    if let Some(obj) = cfg.as_object_mut() {
        obj.remove("webdav");
    }
    let serialized =
        serde_json::to_string_pretty(&cfg).map_err(|e| format!("ERR_CONFIG_SERIALIZE: {}", e))?;
    atomic_write_bytes(&cfg_path, serialized.as_bytes())
        .map_err(|e| format!("ERR_CONFIG_WRITE: {}", e))?;
    Ok(())
}

/// 供鸿蒙 PC 端检查 GitHub 最新版本（走 Rust TLS，规避 ArkWeb rawfile CORS 限制）
pub fn check_github_latest_release() -> Result<serde_json::Value, String> {
    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .user_agent("SecureVault-HarmonyOS-PC")
        .build()
        .map_err(|e| format!("ERR_UPDATE_CLIENT: {}", e))?;
    let resp = client
        .get("https://api.github.com/repos/NovanJex/SecureVault/releases/latest")
        .send()
        .map_err(|e| format!("Network request failed: {}", e))?;
    let code = resp.status().as_u16();
    if !(200..=299).contains(&code) {
        return Err(format!("Could not fetch a valid release JSON (HTTP {})", code));
    }
    let body: serde_json::Value = resp
        .json()
        .map_err(|e| format!("Could not fetch a valid release JSON: {}", e))?;
    let tag = body
        .get("tag_name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim_start_matches('v')
        .to_string();
    let notes = body
        .get("body")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    Ok(serde_json::json!({
        "version": tag,
        "body": notes,
    }))
}

// ============================================================
// 7. C FFI JSON-RPC 分发层（供鸿蒙 C++ NAPI 调用）
// ============================================================

fn arg_str<'a>(args: &'a serde_json::Value, key: &str) -> Result<&'a str, String> {
    args.get(key)
        .and_then(|v| v.as_str())
        .ok_or_else(|| format!("ERR_ARG_MISSING: {}", key))
}

fn arg_str_any<'a>(args: &'a serde_json::Value, keys: &[&str]) -> Result<&'a str, String> {
    for k in keys {
        if let Some(s) = args.get(*k).and_then(|v| v.as_str()) {
            return Ok(s);
        }
    }
    Err(format!("ERR_ARG_MISSING: {}", keys[0]))
}

fn arg_opt_str_any<'a>(args: &'a serde_json::Value, keys: &[&str]) -> Option<&'a str> {
    for k in keys {
        if let Some(s) = args.get(*k).and_then(|v| v.as_str()) {
            return Some(s);
        }
    }
    None
}

fn dispatch_json(cmd: &str, args: &serde_json::Value) -> Result<serde_json::Value, String> {
    match cmd {
        "derive_master_key" => {
            let password = arg_str(args, "password")?;
            let salt_b64 = arg_str(args, "saltB64")?;
            let kdf = args.get("kdf").and_then(|v| v.as_str());
            Ok(serde_json::Value::String(derive_master_key(
                password, salt_b64, kdf,
            )?))
        }
        "encrypt_vault" => {
            let plaintext = arg_str(args, "plaintext")?;
            let key_b64 = arg_str(args, "keyB64")?;
            Ok(serde_json::Value::String(encrypt_vault(plaintext, key_b64)?))
        }
        "decrypt_vault" => {
            let ciphertext_b64 = arg_str(args, "ciphertextB64")?;
            let key_b64 = arg_str(args, "keyB64")?;
            Ok(serde_json::Value::String(decrypt_vault(
                ciphertext_b64,
                key_b64,
            )?))
        }
        "save_vault_file" => {
            let data_dir = Path::new(arg_str(args, "dataDir")?);
            let ciphertext_b64 = arg_str(args, "ciphertextB64")?;
            save_vault_file(data_dir, ciphertext_b64)?;
            Ok(serde_json::Value::Null)
        }
        "load_vault_file" => {
            let data_dir = Path::new(arg_str(args, "dataDir")?);
            Ok(serde_json::Value::String(load_vault_file(data_dir)?))
        }
        "save_vault_base_file" => {
            let data_dir = Path::new(arg_str_any(args, &["dataDir", "data_dir"])?);
            let ciphertext_b64 = arg_str_any(args, &["ciphertextB64", "ciphertext_b64"])?;
            save_vault_base_file(data_dir, ciphertext_b64)?;
            Ok(serde_json::Value::Null)
        }
        "load_vault_base_file" => {
            let data_dir = Path::new(arg_str_any(args, &["dataDir", "data_dir"])?);
            Ok(serde_json::Value::String(load_vault_base_file(data_dir)?))
        }
        "clear_vault_base_file" => {
            let data_dir = Path::new(arg_str_any(args, &["dataDir", "data_dir"])?);
            clear_vault_base_file(data_dir)?;
            Ok(serde_json::Value::Null)
        }
        "merge_vaults" => {
            let local_json = arg_str_any(args, &["localJson", "local_json"])?;
            let remote_json = arg_str_any(args, &["remoteJson", "remote_json"])?;
            let base_json = arg_opt_str_any(args, &["baseJson", "base_json"]);
            let now_iso = arg_opt_str_any(args, &["nowIso", "now_iso"]);
            serde_json::to_value(merge_vaults(local_json, remote_json, base_json, now_iso)?)
                .map_err(|e| e.to_string())
        }
        "apply_merge_resolutions" => {
            let merged_json = arg_str_any(args, &["mergedJson", "merged_json"])?;
            let conflicts: Vec<MergeConflict> = args
                .get("conflicts")
                .cloned()
                .ok_or_else(|| "ERR_ARG_MISSING: conflicts".to_string())
                .and_then(|v| {
                    serde_json::from_value(v)
                        .map_err(|e| format!("ERR_ARG_INVALID: conflicts: {}", e))
                })?;
            let choices: std::collections::HashMap<String, String> = args
                .get("choices")
                .cloned()
                .ok_or_else(|| "ERR_ARG_MISSING: choices".to_string())
                .and_then(|v| {
                    serde_json::from_value(v)
                        .map_err(|e| format!("ERR_ARG_INVALID: choices: {}", e))
                })?;
            let now_iso = arg_opt_str_any(args, &["nowIso", "now_iso"]);
            serde_json::to_value(apply_merge_resolutions(
                merged_json,
                &conflicts,
                &choices,
                now_iso,
            )?)
            .map_err(|e| e.to_string())
        }
        "list_vault_backups" => {
            let data_dir = Path::new(arg_str(args, "dataDir")?);
            serde_json::to_value(list_vault_backups(data_dir)?).map_err(|e| e.to_string())
        }
        "restore_vault_backup" => {
            let data_dir = Path::new(arg_str(args, "dataDir")?);
            let name = arg_str(args, "name")?;
            restore_vault_backup(data_dir, name)?;
            Ok(serde_json::Value::Null)
        }
        "write_export_file" => {
            let path = Path::new(arg_str(args, "path")?);
            let content = arg_str(args, "content")?;
            write_export_file(path, content)?;
            Ok(serde_json::Value::Null)
        }
        "read_export_file" => {
            let path = Path::new(arg_str(args, "path")?);
            Ok(serde_json::Value::String(read_export_file(path)?))
        }
        "decode_text_bytes" => {
            let b64 = arg_str(args, "dataB64")?;
            let bytes = BASE64
                .decode(b64)
                .map_err(|e| format!("ERR_B64_DECODE: {}", e))?;
            Ok(serde_json::Value::String(decode_text_bytes(&bytes)))
        }
        "compute_sha256" => {
            let content = arg_str(args, "content")?;
            Ok(serde_json::Value::String(compute_sha256(content)))
        }
        "write_binary_file" => {
            let path = Path::new(arg_str(args, "path")?);
            let data_b64 = arg_str(args, "dataB64")?;
            write_binary_file(path, data_b64)?;
            Ok(serde_json::Value::Null)
        }
        "generate_totp" => {
            let secret = arg_str(args, "secret")?;
            serde_json::to_value(generate_totp(secret)?).map_err(|e| e.to_string())
        }
        "export_kdbx" => {
            let path = Path::new(arg_str(args, "path")?);
            let items_json = arg_str(args, "itemsJson")?;
            let password = arg_str(args, "password")?;
            export_kdbx(path, items_json, password)?;
            Ok(serde_json::Value::Null)
        }
        "import_kdbx" => {
            let path = Path::new(arg_str(args, "path")?);
            let password = arg_str(args, "password")?;
            Ok(serde_json::Value::String(import_kdbx(path, password)?))
        }
        "webdav_test" => {
            let url = arg_str(args, "url")?;
            let username = arg_str(args, "username")?;
            let password = arg_str(args, "password")?;
            Ok(serde_json::Value::String(webdav_test(
                url, username, password,
            )?))
        }
        "webdav_stat" => {
            let url = arg_str(args, "url")?;
            let username = arg_str(args, "username")?;
            let password = arg_str(args, "password")?;
            serde_json::to_value(webdav_stat(url, username, password)?).map_err(|e| e.to_string())
        }
        "webdav_upload" => {
            let data_dir = Path::new(arg_str(args, "dataDir")?);
            let url = arg_str(args, "url")?;
            let username = arg_str(args, "username")?;
            let password = arg_str(args, "password")?;
            serde_json::to_value(webdav_upload(data_dir, url, username, password)?)
                .map_err(|e| e.to_string())
        }
        "webdav_download" => {
            let url = arg_str(args, "url")?;
            let username = arg_str(args, "username")?;
            let password = arg_str(args, "password")?;
            serde_json::to_value(webdav_download(url, username, password)?)
                .map_err(|e| e.to_string())
        }
        "get_webdav_config" => {
            let config_dir = Path::new(arg_str(args, "configDir")?);
            serde_json::to_value(get_webdav_config(config_dir)?).map_err(|e| e.to_string())
        }
        "save_webdav_config" => {
            let config_dir = Path::new(arg_str(args, "configDir")?);
            let url = arg_str(args, "url")?;
            let username = arg_str(args, "username")?;
            let password_enc = arg_str(args, "passwordEnc")?;
            save_webdav_config(config_dir, url, username, password_enc)?;
            Ok(serde_json::Value::Null)
        }
        "clear_webdav_config" => {
            let config_dir = Path::new(arg_str(args, "configDir")?);
            clear_webdav_config(config_dir)?;
            Ok(serde_json::Value::Null)
        }
        "check_github_latest_release" => check_github_latest_release(),
        _ => Err(format!("ERR_UNKNOWN_CMD: {}", cmd)),
    }
}

pub fn invoke_json_rpc(cmd: &str, args_json: &str) -> String {
    let parsed: Result<serde_json::Value, _> = if args_json.trim().is_empty() {
        Ok(serde_json::json!({}))
    } else {
        serde_json::from_str(args_json)
    };
    let result = match parsed {
        Ok(args) => dispatch_json(cmd, &args),
        Err(e) => Err(format!("ERR_JSON_PARSE: {}", e)),
    };
    match result {
        Ok(data) => serde_json::json!({ "ok": true, "data": data }).to_string(),
        Err(err) => serde_json::json!({ "ok": false, "error": err }).to_string(),
    }
}

#[no_mangle]
pub extern "C" fn sv_invoke(cmd: *const c_char, args_json: *const c_char) -> *mut c_char {
    let out = std::panic::catch_unwind(|| {
        if cmd.is_null() {
            return r#"{"ok":false,"error":"ERR_NULL_CMD"}"#.to_string();
        }
        let cmd_str = unsafe { CStr::from_ptr(cmd) }.to_string_lossy();
        let args_str = if args_json.is_null() {
            std::borrow::Cow::Borrowed("{}")
        } else {
            unsafe { CStr::from_ptr(args_json) }.to_string_lossy()
        };
        invoke_json_rpc(&cmd_str, &args_str)
    })
    .unwrap_or_else(|_| r#"{"ok":false,"error":"ERR_PANIC"}"#.to_string());

    // 替换潜在的内部 NUL 字节，确保 CString::new 永不失败
    let sanitized = out.replace('\0', "");
    CString::new(sanitized)
        .unwrap_or_else(|_| CString::new(r#"{"ok":false,"error":"ERR_CSTRING"}"#).unwrap())
        .into_raw()
}

#[no_mangle]
pub extern "C" fn sv_free_string(ptr: *mut c_char) {
    if !ptr.is_null() {
        unsafe {
            let _ = CString::from_raw(ptr);
        }
    }
}

// ============================================================
// 8. 单元测试
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_normalize_totp_secret() {
        assert_eq!(normalize_totp_secret("gezdgnbvgy3tqojq"), "GEZDGNBVGY3TQOJQ");
        assert_eq!(normalize_totp_secret("GEZD GNBV GY3T"), "GEZDGNBVGY3T");
        assert_eq!(normalize_totp_secret("GEZD-GNBV-GY3T"), "GEZDGNBVGY3T");
        assert_eq!(normalize_totp_secret("GEZDGNBVGY3T===="), "GEZDGNBVGY3T");
        assert_eq!(normalize_totp_secret("  gezd gnbv  "), "GEZDGNBV");
    }

    #[test]
    fn test_generate_totp_variants_same_code() {
        let variants = [
            "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
            "gezdgnbvgy3tqojqgezdgnbvgy3tqojq",
            "GEZD GNBV GY3T QOJQ GEZD GNBV GY3T QOJQ",
        ];
        let codes: Vec<String> = variants
            .iter()
            .map(|s| generate_totp(s).expect("有效密钥应生成成功").code)
            .collect();
        assert_eq!(codes[0], codes[1]);
        assert_eq!(codes[1], codes[2]);
    }

    #[test]
    fn test_generate_totp_invalid_input() {
        assert!(generate_totp("").is_err());
        assert!(generate_totp("!!!not-base32!!!").is_err());
    }

    #[test]
    fn test_generate_totp_80bit_secret() {
        let result = generate_totp("MFRGGZDFMZTWQ2LK");
        assert!(result.is_ok(), "80-bit 密钥应能正常生成验证码: {:?}", result.err());
        let r = result.unwrap();
        assert_eq!(r.code.len(), 6);
        assert!(r.code.chars().all(|c| c.is_ascii_digit()));
    }

    #[test]
    fn test_generate_totp_80bit_known_vector() {
        let key = "MFRGGZDFMZTWQ2LK";
        let bytes = totp_rs::Secret::Encoded(key.to_string()).to_bytes().unwrap();
        let totp = totp_rs::TOTP::new_unchecked(totp_rs::Algorithm::SHA1, 6, 0, 30, bytes);
        assert_eq!(totp.generate(1_700_000_000), "882247");
    }

    #[test]
    fn test_url_encode() {
        assert_eq!(url_encode("GitHub"), "GitHub");
        assert_eq!(url_encode("a b"), "a%20b");
        assert_eq!(
            url_encode("工资卡?备用"),
            "%E5%B7%A5%E8%B5%84%E5%8D%A1%3F%E5%A4%87%E7%94%A8"
        );
    }

    #[test]
    fn test_kdf_and_aes_gcm_roundtrip() {
        let salt = BASE64.encode([42u8; 16]);
        let key_pbkdf2 = derive_master_key("MasterPass!123", &salt, Some("pbkdf2")).unwrap();
        let ct = encrypt_vault("{\"items\":[]}", &key_pbkdf2).unwrap();
        let pt = decrypt_vault(&ct, &key_pbkdf2).unwrap();
        assert_eq!(pt, "{\"items\":[]}");

        let key_argon = derive_master_key("MasterPass!123", &salt, Some("argon2id")).unwrap();
        assert_ne!(key_argon, key_pbkdf2);
        let ct2 = encrypt_vault("你好 SecureVault", &key_argon).unwrap();
        assert_eq!(decrypt_vault(&ct2, &key_argon).unwrap(), "你好 SecureVault");
    }

    #[test]
    fn test_vault_storage_backup_and_rpc() {
        let tmp = std::env::temp_dir().join(format!("sv_core_test_{}", rand::random::<u32>()));
        fs::create_dir_all(&tmp).unwrap();
        let dir_str = tmp.to_string_lossy().to_string();

        // Save twice (first creates vault, second creates a backup)
        let r1 = invoke_json_rpc(
            "save_vault_file",
            &serde_json::json!({ "dataDir": dir_str, "ciphertextB64": "v1_cipher" }).to_string(),
        );
        assert!(r1.contains(r#""ok":true"#), "r1={}", r1);

        let r2 = invoke_json_rpc(
            "save_vault_file",
            &serde_json::json!({ "dataDir": dir_str, "ciphertextB64": "v2_cipher" }).to_string(),
        );
        assert!(r2.contains(r#""ok":true"#), "r2={}", r2);

        let loaded = load_vault_file(&tmp).unwrap();
        assert_eq!(loaded, "v2_cipher");

        let backups = list_vault_backups(&tmp).unwrap();
        assert_eq!(backups.len(), 1);

        restore_vault_backup(&tmp, &backups[0].name).unwrap();
        assert_eq!(load_vault_file(&tmp).unwrap(), "v1_cipher");

        // Reject path traversal
        assert!(restore_vault_backup(&tmp, "../vault.enc").is_err());

        // Unix 平台验证 vault.enc 权限已收紧为 0600
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = fs::metadata(tmp.join("vault.enc")).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o600);
        }

        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_kdbx_roundtrip() {
        let tmp = std::env::temp_dir().join(format!("sv_kdbx_{}.kdbx", rand::random::<u32>()));
        let payload = serde_json::json!({
            "items": [{
                "title": "GitHub",
                "username": "alice",
                "password": "s3cr3t-password",
                "url": "https://github.com",
                "notes": "2FA enabled",
                "folder": "Work",
                "type": "login",
                "isFavorite": true,
                "otpSecret": "MFRGGZDFMZTWQ2LK"
            }]
        })
        .to_string();

        export_kdbx(&tmp, &payload, "kdbx-pass").unwrap();
        let imported = import_kdbx(&tmp, "kdbx-pass").unwrap();
        let parsed: serde_json::Value = serde_json::from_str(&imported).unwrap();
        let items = parsed["items"].as_array().unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0]["title"], "GitHub");
        assert_eq!(items[0]["password"], "s3cr3t-password");
        assert_eq!(items[0]["favorite"], true);

        let _ = fs::remove_file(&tmp);
    }

    #[test]
    fn normalizes_webdav_urls() {
        assert_eq!(
            normalize_webdav_url("https://dav.example.com/dav/SecureVault/").unwrap(),
            "https://dav.example.com/dav/SecureVault/vault.enc"
        );
        assert_eq!(
            normalize_webdav_url("https://dav.example.com/dav/SecureVault").unwrap(),
            "https://dav.example.com/dav/SecureVault/vault.enc"
        );
        assert_eq!(
            normalize_webdav_url("https://dav.example.com/dav/SecureVault/vault.enc").unwrap(),
            "https://dav.example.com/dav/SecureVault/vault.enc"
        );
        assert_eq!(
            normalize_webdav_url("https://cloud.example.com/remote.php/dav/files/alice@example.com").unwrap(),
            "https://cloud.example.com/remote.php/dav/files/alice@example.com/vault.enc"
        );
        assert_eq!(
            normalize_webdav_url("https://dav.example.com").unwrap(),
            "https://dav.example.com/vault.enc"
        );
        assert_eq!(
            normalize_webdav_url("http://127.0.0.1:8080/vault.enc").unwrap(),
            "http://127.0.0.1:8080/vault.enc"
        );
        assert!(normalize_webdav_url("http://dav.example.com/vault.enc").is_err());
        assert!(normalize_webdav_url("http://localhost.evil.com/vault.enc").is_err());
        assert!(normalize_webdav_url("").is_err());
    }

    #[test]
    fn rfc6238_sha1_test_vectors() {
        let secret = totp_rs::Secret::Encoded("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ".to_string());
        let bytes = secret.to_bytes().unwrap();
        let totp = totp_rs::TOTP::new(totp_rs::Algorithm::SHA1, 6, 0, 30, bytes).unwrap();
        let cases = [
            (59u64, "287082"),
            (1111111109, "081804"),
            (1111111111, "050471"),
            (1234567890, "005924"),
            (2000000000, "279037"),
            (20000000000, "353130"),
        ];
        for (time, expected) in cases {
            assert_eq!(totp.generate(time), expected);
        }
    }

    #[test]
    fn non_ascii_totp_and_iso_dt_do_not_panic() {
        assert!(generate_totp("测试中文密钥123456").is_err());
        assert!(parse_iso_dt("2026年12月31日 12:00:00").is_none());
        assert!(parse_iso_dt("2026-12-31T12:00:00+08:00").is_some());
    }

    #[test]
    fn kdbx_history_imports_newest_first() {
        let tmp = std::env::temp_dir().join(format!(
            "sv_kdbx_hist_{}.kdbx",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let payload = serde_json::json!({
            "items": [{
                "type": "login",
                "title": "HistTest",
                "folder": "默认",
                "username": "u",
                "password": "current-pw",
                "passwordHistory": [
                    { "password": "pw-5-newest", "changedAt": "2026-12-05T00:00:00Z" },
                    { "password": "pw-4", "changedAt": "2026-12-04T00:00:00Z" },
                    { "password": "pw-3", "changedAt": "2026-12-03T00:00:00Z" },
                    { "password": "pw-2", "changedAt": "2026-12-02T00:00:00Z" },
                    { "password": "pw-1-oldest", "changedAt": "2026-12-01T00:00:00Z" }
                ]
            }]
        })
        .to_string();
        export_kdbx(&tmp, &payload, "test-pass").unwrap();
        let imported = import_kdbx(&tmp, "test-pass").unwrap();
        let parsed: serde_json::Value = serde_json::from_str(&imported).unwrap();
        let hist = parsed["items"][0]["passwordHistory"].as_array().unwrap();
        assert_eq!(hist.len(), 5);
        assert_eq!(hist[0]["password"], "pw-5-newest");
        assert_eq!(hist[4]["password"], "pw-1-oldest");
        let _ = fs::remove_file(&tmp);
    }

    #[test]
    fn kdbx_export_preserves_existing_otpauth_uri() {
        let tmp = std::env::temp_dir().join(format!(
            "sv_kdbx_otpauth_{}.kdbx",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let custom_uri = "otpauth://totp/Custom?secret=JBSWY3DPEHPK3PXP&algorithm=SHA256&digits=8&period=60";
        let payload = serde_json::json!({
            "items": [{
                "type": "login",
                "title": "CustomOTP",
                "folder": "默认",
                "username": "u",
                "password": "p",
                "otpSecret": custom_uri
            }]
        })
        .to_string();
        export_kdbx(&tmp, &payload, "test-pass").unwrap();
        let mut f = fs::File::open(&tmp).unwrap();
        let db = keepass::Database::open(&mut f, keepass::DatabaseKey::new().with_password("test-pass")).unwrap();
        let mut exported_otp = String::new();
        fn find_otp(group: &keepass::db::Group, out: &mut String) {
            for node in &group.children {
                match node {
                    keepass::db::Node::Entry(e) => {
                        if let Some(v) = e.get("otp") {
                            *out = v.to_string();
                        }
                    }
                    keepass::db::Node::Group(g) => find_otp(g, out),
                }
            }
        }
        find_otp(&db.root, &mut exported_otp);
        assert_eq!(exported_otp, custom_uri);
        let _ = fs::remove_file(&tmp);
    }
}
