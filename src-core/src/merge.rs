use chrono::{DateTime, NaiveDateTime, SecondsFormat, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::{HashMap, HashSet};

const NINETY_DAYS_MS: i64 = 90 * 86_400_000;
const MAX_PASSWORD_HISTORY: usize = 5;

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ConflictKind {
    BothModified,
    LocalDeletedRemoteModified,
    RemoteDeletedLocalModified,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MergeConflict {
    pub id: String,
    pub kind: ConflictKind,
    pub local: Option<Value>,
    pub remote: Option<Value>,
    pub changed_fields: Vec<String>,
}

#[derive(Serialize, Deserialize, Debug, Clone, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MergeStats {
    pub auto_added_from_remote: usize,
    pub auto_updated_from_remote: usize,
    pub auto_deleted_from_remote: usize,
    pub local_only_kept: usize,
    pub conflict_count: usize,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MergeResult {
    pub merged_json: String,
    pub conflicts: Vec<MergeConflict>,
    pub stats: MergeStats,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ApplyResolutionsResult {
    pub final_json: String,
}

/// 解析时间戳为 Unix 毫秒：支持 RFC3339 / ISO-8601 UTC（含偏移）及旧版 `YYYY-MM-DD HH:MM`
pub fn parse_ts_ms(s: &str) -> Option<i64> {
    let trimmed = s.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Ok(dt) = DateTime::parse_from_rfc3339(trimmed) {
        return Some(dt.timestamp_millis());
    }
    for fmt in [
        "%Y-%m-%d %H:%M",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%dT%H:%M:%S",
        "%Y-%m-%dT%H:%M",
    ] {
        if let Ok(ndt) = NaiveDateTime::parse_from_str(trimmed, fmt) {
            return Some(ndt.and_utc().timestamp_millis());
        }
    }
    None
}

fn resolve_now_iso(now_iso: Option<&str>) -> String {
    match now_iso.map(str::trim) {
        Some(s) if !s.is_empty() => s.to_string(),
        _ => Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
    }
}

pub fn normalize_folder_name(name: &str) -> String {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || matches!(
            trimmed,
            "未分类" | "未分组" | "Default" | "default" | "Uncategorized" | "默认"
        )
    {
        "默认".to_string()
    } else {
        trimmed.to_string()
    }
}

fn is_ignored_semantic_field(key: &str) -> bool {
    matches!(
        key,
        "strength" | "lastUsedAt" | "updatedAt" | "passwordHistory"
    )
}

fn is_bool_default_false_field(key: &str) -> bool {
    matches!(key, "isFavorite" | "ignoreSecurityWarning")
}

fn normalize_field_value(key: &str, val: Option<&Value>) -> Value {
    if key == "folder" {
        let s = val.and_then(Value::as_str).unwrap_or("");
        return Value::String(normalize_folder_name(s));
    }
    if is_bool_default_false_field(key) {
        return Value::Bool(val.and_then(Value::as_bool).unwrap_or(false));
    }
    if key == "customFields" {
        return match val {
            Some(Value::Object(m)) if !m.is_empty() => Value::Object(m.clone()),
            _ => Value::Null,
        };
    }
    match val {
        None | Some(Value::Null) => Value::Null,
        Some(Value::String(s)) if s.is_empty() => Value::Null,
        Some(v) => v.clone(),
    }
}

/// 语义比较两个条目是否等价（忽略 strength / lastUsedAt / updatedAt / passwordHistory）
pub fn item_semantic_eq(a: &Value, b: &Value) -> bool {
    compute_changed_fields(a, b).is_empty()
}

pub fn compute_changed_fields(a: &Value, b: &Value) -> Vec<String> {
    let (Some(ao), Some(bo)) = (a.as_object(), b.as_object()) else {
        return if a == b {
            Vec::new()
        } else {
            vec!["value".to_string()]
        };
    };

    let mut keys: HashSet<&str> = HashSet::new();
    for k in ao.keys() {
        if !is_ignored_semantic_field(k) {
            keys.insert(k.as_str());
        }
    }
    for k in bo.keys() {
        if !is_ignored_semantic_field(k) {
            keys.insert(k.as_str());
        }
    }

    let mut diff: Vec<String> = keys
        .into_iter()
        .filter(|k| normalize_field_value(k, ao.get(*k)) != normalize_field_value(k, bo.get(*k)))
        .map(String::from)
        .collect();

    const PRIORITY: &[&str] = &[
        "title",
        "username",
        "password",
        "url",
        "folder",
        "otpSecret",
        "notes",
        "cardName",
        "cardNumber",
        "cardExpiry",
        "cardCvv",
        "identityName",
        "identityEmail",
        "identityPhone",
        "identityAddress",
        "customFields",
        "expiresAt",
        "isFavorite",
        "deletedAt",
    ];
    diff.sort_by(|x, y| {
        let px = PRIORITY.iter().position(|p| p == x).unwrap_or(usize::MAX);
        let py = PRIORITY.iter().position(|p| p == y).unwrap_or(usize::MAX);
        px.cmp(&py).then_with(|| x.cmp(y))
    });
    diff
}

fn extract_password_history(item: &Value) -> Vec<(String, String)> {
    let Some(arr) = item.get("passwordHistory").and_then(Value::as_array) else {
        return Vec::new();
    };
    arr.iter()
        .filter_map(|entry| {
            let pw = entry.get("password").and_then(Value::as_str)?;
            if pw.is_empty() {
                return None;
            }
            let ts = entry
                .get("changedAt")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            Some((pw.to_string(), ts))
        })
        .collect()
}

/// 合并密码历史：按密码去重（保留最新 changedAt），按时间降序排列，最多保留 5 条
fn merge_password_histories(
    first: Vec<(String, String)>,
    second: Vec<(String, String)>,
) -> Vec<Value> {
    let mut best_by_pw: HashMap<String, (String, i64, usize)> = HashMap::new();
    for (idx, (pw, ts)) in first.into_iter().chain(second).enumerate() {
        if pw.is_empty() {
            continue;
        }
        let ms = parse_ts_ms(&ts).unwrap_or(i64::MIN);
        match best_by_pw.get(&pw) {
            Some((_, prev_ms, _)) if *prev_ms >= ms => {}
            _ => {
                best_by_pw.insert(pw, (ts, ms, idx));
            }
        }
    }
    let mut entries: Vec<(String, String, i64, usize)> = best_by_pw
        .into_iter()
        .map(|(pw, (ts, ms, idx))| (pw, ts, ms, idx))
        .collect();
    entries.sort_by(|a, b| b.2.cmp(&a.2).then_with(|| a.3.cmp(&b.3)));
    entries.truncate(MAX_PASSWORD_HISTORY);
    entries
        .into_iter()
        .map(|(password, changed_at, _, _)| {
            serde_json::json!({
                "password": password,
                "changedAt": changed_at,
            })
        })
        .collect()
}

/// 在保留前置条目（如冲突中被覆盖的密码）的前提下合并历史并去重、截断至 5 条
fn merge_password_histories_with_front(
    front: Option<(String, String)>,
    first: Vec<(String, String)>,
    second: Vec<(String, String)>,
) -> Vec<Value> {
    let mut result: Vec<Value> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    if let Some((pw, ts)) = front {
        if !pw.is_empty() {
            seen.insert(pw.clone());
            result.push(serde_json::json!({
                "password": pw,
                "changedAt": ts,
            }));
        }
    }

    for entry in merge_password_histories(first, second) {
        if result.len() >= MAX_PASSWORD_HISTORY {
            break;
        }
        let pw = entry
            .get("password")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        if !pw.is_empty() && seen.insert(pw) {
            result.push(entry);
        }
    }

    result
}

fn pick_newer_ts(a: Option<&str>, b: Option<&str>) -> Option<String> {
    match (a.filter(|s| !s.trim().is_empty()), b.filter(|s| !s.trim().is_empty())) {
        (Some(sa), Some(sb)) => {
            let ma = parse_ts_ms(sa).unwrap_or(i64::MIN);
            let mb = parse_ts_ms(sb).unwrap_or(i64::MIN);
            if mb > ma {
                Some(sb.to_string())
            } else {
                Some(sa.to_string())
            }
        }
        (Some(sa), None) => Some(sa.to_string()),
        (None, Some(sb)) => Some(sb.to_string()),
        (None, None) => None,
    }
}

fn merge_telemetry_and_history(winner: &Value, other: &Value, preserve_unknown_from_other: bool) -> Value {
    let mut out = winner.clone();
    let Some(obj) = out.as_object_mut() else {
        return out;
    };

    if preserve_unknown_from_other {
        if let Some(other_obj) = other.as_object() {
            for (k, v) in other_obj {
                if !obj.contains_key(k) {
                    obj.insert(k.clone(), v.clone());
                }
            }
        }
    }

    let merged_hist = merge_password_histories(
        extract_password_history(winner),
        extract_password_history(other),
    );
    if !merged_hist.is_empty() {
        obj.insert("passwordHistory".to_string(), Value::Array(merged_hist));
    }

    if let Some(newer_used) = pick_newer_ts(
        winner.get("lastUsedAt").and_then(Value::as_str),
        other.get("lastUsedAt").and_then(Value::as_str),
    ) {
        obj.insert("lastUsedAt".to_string(), Value::String(newer_used));
    }

    out
}

fn merge_equal_items(local: &Value, remote: &Value) -> Value {
    let mut out = merge_telemetry_and_history(local, remote, true);
    if let Some(obj) = out.as_object_mut() {
        if let Some(newer_updated) = pick_newer_ts(
            local.get("updatedAt").and_then(Value::as_str),
            remote.get("updatedAt").and_then(Value::as_str),
        ) {
            obj.insert("updatedAt".to_string(), Value::String(newer_updated));
        }
    }
    out
}

fn extract_items_ordered(root: &Value) -> (Vec<String>, HashMap<String, Value>) {
    let mut order = Vec::new();
    let mut map = HashMap::new();
    if let Some(arr) = root.get("items").and_then(Value::as_array) {
        for item in arr {
            if let Some(id) = item.get("id").and_then(Value::as_str) {
                if !id.is_empty() {
                    if !map.contains_key(id) {
                        order.push(id.to_string());
                    }
                    map.insert(id.to_string(), item.clone());
                }
            }
        }
    }
    (order, map)
}

fn extract_tombstones(root: &Value) -> HashMap<String, String> {
    let mut map = HashMap::new();
    if let Some(obj) = root.get("tombstones").and_then(Value::as_object) {
        for (k, v) in obj {
            if let Some(ts) = v.as_str() {
                map.insert(k.clone(), ts.to_string());
            }
        }
    }
    map
}

fn upsert_tombstone(map: &mut HashMap<String, String>, id: &str, ts: &str) {
    match map.get(id) {
        Some(existing) => {
            if let Some(newer) = pick_newer_ts(Some(existing), Some(ts)) {
                map.insert(id.to_string(), newer);
            }
        }
        None => {
            map.insert(id.to_string(), ts.to_string());
        }
    }
}

fn merge_folders(
    local_root: &Value,
    remote_root: &Value,
    base_root: Option<&Value>,
    merged_items: &[Value],
) -> Vec<Value> {
    let collect = |root: &Value| -> (Vec<String>, HashMap<String, Value>) {
        let mut order = Vec::new();
        let mut by_norm: HashMap<String, Value> = HashMap::new();
        if let Some(arr) = root.get("folders").and_then(Value::as_array) {
            for f in arr {
                let raw_name = f.get("name").and_then(Value::as_str).unwrap_or("");
                let norm = normalize_folder_name(raw_name);
                if !by_norm.contains_key(&norm) {
                    order.push(norm.clone());
                    let mut cloned = f.clone();
                    if let Some(obj) = cloned.as_object_mut() {
                        obj.insert("name".to_string(), Value::String(norm.clone()));
                    }
                    by_norm.insert(norm, cloned);
                }
            }
        }
        (order, by_norm)
    };

    let (local_order, local_map) = collect(local_root);
    let (remote_order, remote_map) = collect(remote_root);
    let base_names: HashSet<String> = base_root
        .map(|b| collect(b).1.into_keys().collect())
        .unwrap_or_default();

    let referenced_folders: HashSet<String> = merged_items
        .iter()
        .filter_map(|item| item.get("folder").and_then(Value::as_str))
        .map(normalize_folder_name)
        .collect();

    let mut all_norms: Vec<String> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    for name in local_order.into_iter().chain(remote_order) {
        if seen.insert(name.clone()) {
            all_norms.push(name);
        }
    }

    let mut result = Vec::new();
    for norm in all_norms {
        let in_local = local_map.contains_key(&norm);
        let in_remote = remote_map.contains_key(&norm);
        let in_base = base_root.is_some() && base_names.contains(&norm);

        // 若有 base 且某一端删除了该文件夹，且合并后的条目不再引用该文件夹，则尊重删除
        if in_base && (!in_local || !in_remote) && !referenced_folders.contains(&norm) {
            continue;
        }

        if let Some(f) = local_map.get(&norm).or_else(|| remote_map.get(&norm)) {
            result.push(f.clone());
        }
    }

    result
}

fn normalized_totp_key(v: &Value) -> String {
    v.get("secret")
        .and_then(Value::as_str)
        .map(crate::normalize_totp_secret)
        .unwrap_or_default()
}

fn merge_standalone_totps(
    local_root: &Value,
    remote_root: &Value,
    base_root: Option<&Value>,
) -> Option<Value> {
    let has_local = local_root.get("standaloneTotps").is_some();
    let has_remote = remote_root.get("standaloneTotps").is_some();
    if !has_local && !has_remote {
        return None;
    }

    let collect = |root: &Value| -> (Vec<String>, HashMap<String, Value>) {
        let mut order = Vec::new();
        let mut map = HashMap::new();
        if let Some(arr) = root.get("standaloneTotps").and_then(Value::as_array) {
            for entry in arr {
                if let Some(id) = entry.get("id").and_then(Value::as_str) {
                    if !id.is_empty() {
                        if !map.contains_key(id) {
                            order.push(id.to_string());
                        }
                        map.insert(id.to_string(), entry.clone());
                    }
                }
            }
        }
        (order, map)
    };

    let (local_order, local_map) = collect(local_root);
    let (remote_order, remote_map) = collect(remote_root);
    let base_map = base_root.map(|b| collect(b).1);

    let mut all_ids = Vec::new();
    let mut seen_ids = HashSet::new();
    for id in local_order.into_iter().chain(remote_order) {
        if seen_ids.insert(id.clone()) {
            all_ids.push(id);
        }
    }

    let mut merged: Vec<Value> = Vec::new();
    let mut seen_secrets: HashSet<String> = HashSet::new();

    for id in all_ids {
        let loc = local_map.get(&id);
        let rem = remote_map.get(&id);
        let chosen: Option<Value> = match (loc, rem) {
            (Some(l), Some(r)) => {
                if l == r {
                    Some(l.clone())
                } else if let Some(b) = base_map.as_ref().and_then(|m| m.get(&id)) {
                    if l == b {
                        Some(r.clone())
                    } else if r == b {
                        Some(l.clone())
                    } else {
                        let lt = l
                            .get("updatedAt")
                            .and_then(Value::as_str)
                            .and_then(parse_ts_ms)
                            .unwrap_or(i64::MIN);
                        let rt = r
                            .get("updatedAt")
                            .and_then(Value::as_str)
                            .and_then(parse_ts_ms)
                            .unwrap_or(i64::MIN);
                        if rt > lt {
                            Some(r.clone())
                        } else {
                            Some(l.clone())
                        }
                    }
                } else {
                    let lt = l
                        .get("updatedAt")
                        .and_then(Value::as_str)
                        .and_then(parse_ts_ms)
                        .unwrap_or(i64::MIN);
                    let rt = r
                        .get("updatedAt")
                        .and_then(Value::as_str)
                        .and_then(parse_ts_ms)
                        .unwrap_or(i64::MIN);
                    if rt > lt {
                        Some(r.clone())
                    } else {
                        Some(l.clone())
                    }
                }
            }
            (Some(l), None) => {
                if base_map.as_ref().is_some_and(|m| m.contains_key(&id)) {
                    None // deleted on remote
                } else {
                    Some(l.clone())
                }
            }
            (None, Some(r)) => {
                if base_map.as_ref().is_some_and(|m| m.contains_key(&id)) {
                    None // deleted on local
                } else {
                    Some(r.clone())
                }
            }
            (None, None) => None,
        };

        if let Some(entry) = chosen {
            let norm_sec = normalized_totp_key(&entry);
            if !norm_sec.is_empty() && !seen_secrets.insert(norm_sec) {
                continue;
            }
            merged.push(entry);
        }
    }

    Some(Value::Array(merged))
}

/// 三路 / 二路条目级智能合并
pub fn merge_vaults(
    local_json: &str,
    remote_json: &str,
    base_json: Option<&str>,
    now_iso: Option<&str>,
) -> Result<MergeResult, String> {
    let local_root: Value =
        serde_json::from_str(local_json).map_err(|e| format!("ERR_MERGE_LOCAL_JSON: {}", e))?;
    let remote_root: Value =
        serde_json::from_str(remote_json).map_err(|e| format!("ERR_MERGE_REMOTE_JSON: {}", e))?;
    if !local_root.is_object() || !remote_root.is_object() {
        return Err("ERR_MERGE_ROOT: vault JSON root must be an object".to_string());
    }

    let base_root: Option<Value> = base_json
        .filter(|s| !s.trim().is_empty())
        .and_then(|s| serde_json::from_str::<Value>(s).ok())
        .filter(Value::is_object);

    let now = resolve_now_iso(now_iso);
    let now_ms = parse_ts_ms(&now).unwrap_or_else(|| Utc::now().timestamp_millis());

    let (local_order, local_map) = extract_items_ordered(&local_root);
    let (remote_order, remote_map) = extract_items_ordered(&remote_root);
    let base_map: Option<HashMap<String, Value>> =
        base_root.as_ref().map(|b| extract_items_ordered(b).1);

    let local_tombstones = extract_tombstones(&local_root);
    let remote_tombstones = extract_tombstones(&remote_root);
    let mut merged_tombstones: HashMap<String, String> = HashMap::new();
    for (id, ts) in &local_tombstones {
        upsert_tombstone(&mut merged_tombstones, id, ts);
    }
    for (id, ts) in &remote_tombstones {
        upsert_tombstone(&mut merged_tombstones, id, ts);
    }

    let mut all_ids = Vec::new();
    let mut seen_ids = HashSet::new();
    for id in local_order.into_iter().chain(remote_order) {
        if seen_ids.insert(id.clone()) {
            all_ids.push(id);
        }
    }

    let mut merged_items: Vec<Value> = Vec::new();
    let mut conflicts: Vec<MergeConflict> = Vec::new();
    let mut stats = MergeStats::default();

    for id in all_ids {
        let local_opt = local_map.get(&id);
        let remote_opt = remote_map.get(&id);
        let base_opt = base_map.as_ref().and_then(|m| m.get(&id));
        let has_base = base_map.is_some();

        match (local_opt, remote_opt) {
            (Some(loc), Some(rem)) => {
                if item_semantic_eq(loc, rem) {
                    merged_items.push(merge_equal_items(loc, rem));
                } else if has_base {
                    if let Some(base_item) = base_opt {
                        if item_semantic_eq(loc, base_item) {
                            merged_items.push(merge_telemetry_and_history(rem, loc, true));
                            stats.auto_updated_from_remote += 1;
                        } else if item_semantic_eq(rem, base_item) {
                            merged_items.push(merge_telemetry_and_history(loc, rem, true));
                        } else {
                            conflicts.push(MergeConflict {
                                id: id.clone(),
                                kind: ConflictKind::BothModified,
                                local: Some(loc.clone()),
                                remote: Some(rem.clone()),
                                changed_fields: compute_changed_fields(loc, rem),
                            });
                            merged_items.push(loc.clone());
                        }
                    } else {
                        conflicts.push(MergeConflict {
                            id: id.clone(),
                            kind: ConflictKind::BothModified,
                            local: Some(loc.clone()),
                            remote: Some(rem.clone()),
                            changed_fields: compute_changed_fields(loc, rem),
                        });
                        merged_items.push(loc.clone());
                    }
                } else {
                    conflicts.push(MergeConflict {
                        id: id.clone(),
                        kind: ConflictKind::BothModified,
                        local: Some(loc.clone()),
                        remote: Some(rem.clone()),
                        changed_fields: compute_changed_fields(loc, rem),
                    });
                    merged_items.push(loc.clone());
                }
            }
            (Some(loc), None) => {
                if has_base {
                    if let Some(base_item) = base_opt {
                        if !item_semantic_eq(loc, base_item) {
                            conflicts.push(MergeConflict {
                                id: id.clone(),
                                kind: ConflictKind::RemoteDeletedLocalModified,
                                local: Some(loc.clone()),
                                remote: None,
                                changed_fields: compute_changed_fields(loc, base_item),
                            });
                            merged_items.push(loc.clone());
                            continue;
                        }
                        stats.auto_deleted_from_remote += 1;
                        let ts = remote_tombstones
                            .get(&id)
                            .map(String::as_str)
                            .unwrap_or(&now);
                        upsert_tombstone(&mut merged_tombstones, &id, ts);
                    } else if let Some(tomb_ts) = remote_tombstones.get(&id) {
                        let tomb_ms = parse_ts_ms(tomb_ts).unwrap_or(i64::MIN);
                        let loc_ms = loc
                            .get("updatedAt")
                            .and_then(Value::as_str)
                            .and_then(parse_ts_ms)
                            .unwrap_or(i64::MIN);
                        if tomb_ms >= loc_ms {
                            stats.auto_deleted_from_remote += 1;
                            upsert_tombstone(&mut merged_tombstones, &id, tomb_ts);
                        } else {
                            merged_items.push(loc.clone());
                            stats.local_only_kept += 1;
                        }
                    } else {
                        merged_items.push(loc.clone());
                        stats.local_only_kept += 1;
                    }
                } else if let Some(tomb_ts) = remote_tombstones.get(&id) {
                    let tomb_ms = parse_ts_ms(tomb_ts).unwrap_or(i64::MIN);
                    let loc_ms = loc
                        .get("updatedAt")
                        .and_then(Value::as_str)
                        .and_then(parse_ts_ms)
                        .unwrap_or(i64::MIN);
                    if tomb_ms >= loc_ms {
                        stats.auto_deleted_from_remote += 1;
                        upsert_tombstone(&mut merged_tombstones, &id, tomb_ts);
                    } else {
                        merged_items.push(loc.clone());
                        stats.local_only_kept += 1;
                    }
                } else {
                    merged_items.push(loc.clone());
                    stats.local_only_kept += 1;
                }
            }
            (None, Some(rem)) => {
                if has_base {
                    if let Some(base_item) = base_opt {
                        if !item_semantic_eq(rem, base_item) {
                            conflicts.push(MergeConflict {
                                id: id.clone(),
                                kind: ConflictKind::LocalDeletedRemoteModified,
                                local: None,
                                remote: Some(rem.clone()),
                                changed_fields: compute_changed_fields(rem, base_item),
                            });
                            continue;
                        }
                        let ts = local_tombstones
                            .get(&id)
                            .map(String::as_str)
                            .unwrap_or(&now);
                        upsert_tombstone(&mut merged_tombstones, &id, ts);
                    } else if let Some(tomb_ts) = local_tombstones.get(&id) {
                        let tomb_ms = parse_ts_ms(tomb_ts).unwrap_or(i64::MIN);
                        let rem_ms = rem
                            .get("updatedAt")
                            .and_then(Value::as_str)
                            .and_then(parse_ts_ms)
                            .unwrap_or(i64::MIN);
                        if tomb_ms >= rem_ms {
                            upsert_tombstone(&mut merged_tombstones, &id, tomb_ts);
                        } else {
                            merged_items.push(rem.clone());
                            stats.auto_added_from_remote += 1;
                        }
                    } else {
                        merged_items.push(rem.clone());
                        stats.auto_added_from_remote += 1;
                    }
                } else if let Some(tomb_ts) = local_tombstones.get(&id) {
                    let tomb_ms = parse_ts_ms(tomb_ts).unwrap_or(i64::MIN);
                    let rem_ms = rem
                        .get("updatedAt")
                        .and_then(Value::as_str)
                        .and_then(parse_ts_ms)
                        .unwrap_or(i64::MIN);
                    if tomb_ms >= rem_ms {
                        upsert_tombstone(&mut merged_tombstones, &id, tomb_ts);
                    } else {
                        merged_items.push(rem.clone());
                        stats.auto_added_from_remote += 1;
                    }
                } else {
                    merged_items.push(rem.clone());
                    stats.auto_added_from_remote += 1;
                }
            }
            (None, None) => {}
        }
    }

    stats.conflict_count = conflicts.len();

    // Tombstones: 移除仍存在于 merged_items 中的条目，并清理超过 90 天的旧墓碑
    let active_ids: HashSet<String> = merged_items
        .iter()
        .filter_map(|i| i.get("id").and_then(Value::as_str).map(String::from))
        .collect();
    merged_tombstones.retain(|id, ts| {
        if active_ids.contains(id) {
            return false;
        }
        if let Some(ts_ms) = parse_ts_ms(ts) {
            now_ms - ts_ms <= NINETY_DAYS_MS
        } else {
            true
        }
    });

    let merged_folders = merge_folders(
        &local_root,
        &remote_root,
        base_root.as_ref(),
        &merged_items,
    );
    let merged_totps = merge_standalone_totps(&local_root, &remote_root, base_root.as_ref());

    // 保留所有顶层未知字段：先写入 remote，再以 local 覆盖（本机配置如 autoLockTimeout 优先）
    let mut out_root = Map::new();
    if let Some(robj) = remote_root.as_object() {
        for (k, v) in robj {
            out_root.insert(k.clone(), v.clone());
        }
    }
    if let Some(lobj) = local_root.as_object() {
        for (k, v) in lobj {
            out_root.insert(k.clone(), v.clone());
        }
    }

    out_root.insert("items".to_string(), Value::Array(merged_items));
    out_root.insert("folders".to_string(), Value::Array(merged_folders));
    if !merged_tombstones.is_empty()
        || local_root.get("tombstones").is_some()
        || remote_root.get("tombstones").is_some()
    {
        let mut tomb_obj = Map::new();
        let mut keys: Vec<String> = merged_tombstones.keys().cloned().collect();
        keys.sort();
        for k in keys {
            if let Some(v) = merged_tombstones.remove(&k) {
                tomb_obj.insert(k, Value::String(v));
            }
        }
        out_root.insert("tombstones".to_string(), Value::Object(tomb_obj));
    }
    if let Some(totps) = merged_totps {
        out_root.insert("standaloneTotps".to_string(), totps);
    }

    let merged_json = serde_json::to_string(&Value::Object(out_root))
        .map_err(|e| format!("ERR_MERGE_SERIALIZE: {}", e))?;

    Ok(MergeResult {
        merged_json,
        conflicts,
        stats,
    })
}

/// 应用逐条冲突裁决：被覆盖方的密码自动压入胜出方的 passwordHistory（去重，上限 5）
pub fn apply_merge_resolutions(
    merged_json: &str,
    conflicts: &[MergeConflict],
    choices: &HashMap<String, String>,
    now_iso: Option<&str>,
) -> Result<ApplyResolutionsResult, String> {
    let mut root: Value =
        serde_json::from_str(merged_json).map_err(|e| format!("ERR_MERGE_PARSE: {}", e))?;
    let Some(root_obj) = root.as_object_mut() else {
        return Err("ERR_MERGE_ROOT: merged JSON root must be an object".to_string());
    };

    let now = resolve_now_iso(now_iso);

    let mut items: Vec<Value> = root_obj
        .get("items")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    let mut tombstones: Map<String, Value> = root_obj
        .get("tombstones")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();

    for conflict in conflicts {
        let choice = choices
            .get(&conflict.id)
            .map(String::as_str)
            .unwrap_or("local");

        let (winner, loser) = if choice == "remote" {
            (conflict.remote.as_ref(), conflict.local.as_ref())
        } else {
            (conflict.local.as_ref(), conflict.remote.as_ref())
        };

        match winner {
            Some(win_val) => {
                let mut resolved = win_val.clone();
                if let (Some(res_obj), Some(lose_val)) = (resolved.as_object_mut(), loser) {
                    // 保留败方独有的未知扩展字段（如移动端附加字段），不因冲突裁决丢失
                    if let Some(lose_obj) = lose_val.as_object() {
                        for (k, v) in lose_obj {
                            if !res_obj.contains_key(k) {
                                res_obj.insert(k.clone(), v.clone());
                            }
                        }
                    }

                    let win_pw = win_val
                        .get("password")
                        .and_then(Value::as_str)
                        .unwrap_or("");
                    let lose_pw = lose_val
                        .get("password")
                        .and_then(Value::as_str)
                        .unwrap_or("");
                    let front = if !lose_pw.is_empty() && lose_pw != win_pw {
                        let lose_ts = lose_val
                            .get("updatedAt")
                            .and_then(Value::as_str)
                            .filter(|s| !s.trim().is_empty())
                            .unwrap_or(&now)
                            .to_string();
                        Some((lose_pw.to_string(), lose_ts))
                    } else {
                        None
                    };

                    let merged_hist = merge_password_histories_with_front(
                        front,
                        extract_password_history(win_val),
                        extract_password_history(lose_val),
                    );
                    if !merged_hist.is_empty() {
                        res_obj.insert("passwordHistory".to_string(), Value::Array(merged_hist));
                    }

                    if let Some(newer_used) = pick_newer_ts(
                        win_val.get("lastUsedAt").and_then(Value::as_str),
                        lose_val.get("lastUsedAt").and_then(Value::as_str),
                    ) {
                        res_obj.insert("lastUsedAt".to_string(), Value::String(newer_used));
                    }
                }

                if let Some(pos) = items
                    .iter()
                    .position(|i| i.get("id").and_then(Value::as_str) == Some(conflict.id.as_str()))
                {
                    items[pos] = resolved;
                } else {
                    items.push(resolved);
                }
                tombstones.remove(&conflict.id);
            }
            None => {
                items.retain(|i| i.get("id").and_then(Value::as_str) != Some(conflict.id.as_str()));
                tombstones.insert(conflict.id.clone(), Value::String(now.clone()));
            }
        }
    }

    // 确保冲突裁决保留下来的条目所引用文件夹存在于 folders 列表中
    let mut folders: Vec<Value> = root_obj
        .get("folders")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let mut existing_folders: HashSet<String> = folders
        .iter()
        .filter_map(|f| f.get("name").and_then(Value::as_str))
        .map(normalize_folder_name)
        .collect();
    for item in &items {
        let raw_folder = item.get("folder").and_then(Value::as_str).unwrap_or("");
        let norm = normalize_folder_name(raw_folder);
        if norm != "默认" && existing_folders.insert(norm.clone()) {
            folders.push(serde_json::json!({
                "id": format!("folder-{}", crate::compute_sha256(&norm)[..12].to_string()),
                "name": norm,
                "icon": "folder"
            }));
        }
    }

    root_obj.insert("items".to_string(), Value::Array(items));
    root_obj.insert("folders".to_string(), Value::Array(folders));
    if !tombstones.is_empty() || root_obj.contains_key("tombstones") {
        root_obj.insert("tombstones".to_string(), Value::Object(tombstones));
    }

    let final_json = serde_json::to_string(&root)
        .map_err(|e| format!("ERR_MERGE_SERIALIZE: {}", e))?;
    Ok(ApplyResolutionsResult { final_json })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn make_item(id: &str, title: &str, password: &str, updated_at: &str) -> Value {
        json!({
            "id": id,
            "type": "login",
            "title": title,
            "folder": "默认",
            "username": "alice",
            "password": password,
            "url": "https://example.com",
            "notes": "",
            "strength": "strong",
            "updatedAt": updated_at
        })
    }

    #[test]
    fn three_way_auto_merge_disjoint_edits() {
        let base = json!({
            "items": [
                make_item("a", "GitHub", "old_a", "2026-12-01T10:00:00.000Z"),
                make_item("b", "Gmail", "old_b", "2026-12-01T10:00:00.000Z")
            ],
            "folders": [{ "id": "f1", "name": "工作", "icon": "briefcase" }],
            "autoLockTimeout": 15
        });
        let local = json!({
            "items": [
                make_item("a", "GitHub", "new_a_desktop", "2026-12-25T01:00:00.000Z"),
                make_item("b", "Gmail", "old_b", "2026-12-01T10:00:00.000Z")
            ],
            "folders": [{ "id": "f1", "name": "工作", "icon": "briefcase" }],
            "autoLockTimeout": 15
        });
        let remote = json!({
            "items": [
                make_item("a", "GitHub", "old_a", "2026-12-01T10:00:00.000Z"),
                make_item("b", "Gmail", "new_b_mobile", "2026-12-25T02:00:00.000Z"),
                make_item("c", "Notion", "pass_c", "2026-12-25T02:05:00.000Z")
            ],
            "folders": [{ "id": "f1", "name": "工作", "icon": "briefcase" }],
            "autoLockTimeout": 5
        });

        let res = merge_vaults(
            &local.to_string(),
            &remote.to_string(),
            Some(&base.to_string()),
            Some("2026-12-25T04:00:00.000Z"),
        )
        .unwrap();

        assert!(res.conflicts.is_empty());
        assert_eq!(res.stats.auto_updated_from_remote, 1);
        assert_eq!(res.stats.auto_added_from_remote, 1);
        assert_eq!(res.stats.conflict_count, 0);

        let merged: Value = serde_json::from_str(&res.merged_json).unwrap();
        let items = merged["items"].as_array().unwrap();
        assert_eq!(items.len(), 3);
        let by_id: HashMap<&str, &Value> = items
            .iter()
            .map(|i| (i["id"].as_str().unwrap(), i))
            .collect();
        assert_eq!(by_id["a"]["password"], "new_a_desktop");
        assert_eq!(by_id["b"]["password"], "new_b_mobile");
        assert_eq!(by_id["c"]["password"], "pass_c");
        // 本机配置 autoLockTimeout 优先
        assert_eq!(merged["autoLockTimeout"], 15);
    }

    #[test]
    fn both_modified_emits_conflict_and_resolution_preserves_password_history() {
        let base = json!({
            "items": [make_item("a", "GitHub", "v0", "2026-12-01T10:00:00.000Z")],
            "folders": []
        });
        let mut local_item = make_item("a", "GitHub", "v_local", "2026-12-25T03:00:00.000Z");
        local_item["notes"] = json!("desktop note");
        local_item["passwordHistory"] = json!([
            { "password": "h1", "changedAt": "2026-11-01T00:00:00.000Z" },
            { "password": "h2", "changedAt": "2026-11-02T00:00:00.000Z" },
            { "password": "h3", "changedAt": "2026-11-03T00:00:00.000Z" },
            { "password": "h4", "changedAt": "2026-11-04T00:00:00.000Z" },
            { "password": "h5", "changedAt": "2026-11-05T00:00:00.000Z" }
        ]);
        let mut remote_item = make_item("a", "GitHub", "v_remote", "2026-12-25T03:10:00.000Z");
        remote_item["notes"] = json!("mobile note");
        remote_item["passwordHistory"] = json!([
            { "password": "h5", "changedAt": "2026-11-05T00:00:00.000Z" }
        ]);

        let res = merge_vaults(
            &json!({ "items": [local_item], "folders": [] }).to_string(),
            &json!({ "items": [remote_item], "folders": [] }).to_string(),
            Some(&base.to_string()),
            Some("2026-12-25T04:00:00.000Z"),
        )
        .unwrap();

        assert_eq!(res.conflicts.len(), 1);
        assert_eq!(res.conflicts[0].kind, ConflictKind::BothModified);
        assert_eq!(
            res.conflicts[0].changed_fields,
            vec!["password".to_string(), "notes".to_string()]
        );

        let mut choices = HashMap::new();
        choices.insert("a".to_string(), "remote".to_string());
        let applied = apply_merge_resolutions(
            &res.merged_json,
            &res.conflicts,
            &choices,
            Some("2026-12-25T04:05:00.000Z"),
        )
        .unwrap();

        let final_val: Value = serde_json::from_str(&applied.final_json).unwrap();
        let item = &final_val["items"][0];
        assert_eq!(item["password"], "v_remote");
        assert_eq!(item["notes"], "mobile note");
        let hist = item["passwordHistory"].as_array().unwrap();
        assert_eq!(hist.len(), 5);
        assert_eq!(hist[0]["password"], "v_local");
        assert_eq!(hist[0]["changedAt"], "2026-12-25T03:00:00.000Z");
        // 去重：h5 只出现一次
        let h5_count = hist.iter().filter(|e| e["password"] == "h5").count();
        assert_eq!(h5_count, 1);
    }

    #[test]
    fn tombstone_prevents_resurrection_and_gc_after_90_days() {
        let local = json!({
            "items": [make_item("a", "OldItem", "p1", "2026-12-20T00:00:00.000Z")],
            "folders": [],
            "tombstones": {
                "ancient": "2026-01-01T00:00:00.000Z",
                "recent": "2026-12-01T00:00:00.000Z"
            }
        });
        let remote = json!({
            "items": [],
            "folders": [],
            "tombstones": {
                "a": "2026-12-24T00:00:00.000Z"
            }
        });

        let res = merge_vaults(
            &local.to_string(),
            &remote.to_string(),
            None,
            Some("2026-12-25T00:00:00.000Z"),
        )
        .unwrap();

        assert!(res.conflicts.is_empty());
        assert_eq!(res.stats.auto_deleted_from_remote, 1);
        let merged: Value = serde_json::from_str(&res.merged_json).unwrap();
        assert!(merged["items"].as_array().unwrap().is_empty());
        let tombs = merged["tombstones"].as_object().unwrap();
        assert!(tombs.contains_key("a"));
        assert!(tombs.contains_key("recent"));
        assert!(!tombs.contains_key("ancient"));
    }

    #[test]
    fn delete_vs_edit_conflicts_both_directions() {
        let base = json!({
            "items": [
                make_item("a", "ItemA", "p0", "2026-12-01T00:00:00.000Z"),
                make_item("b", "ItemB", "p0", "2026-12-01T00:00:00.000Z")
            ],
            "folders": []
        });
        // local edits A, deletes B
        let local = json!({
            "items": [make_item("a", "ItemA", "p_local", "2026-12-25T01:00:00.000Z")],
            "folders": [],
            "tombstones": { "b": "2026-12-25T01:00:00.000Z" }
        });
        // remote deletes A, edits B
        let remote = json!({
            "items": [make_item("b", "ItemB", "p_remote", "2026-12-25T02:00:00.000Z")],
            "folders": [],
            "tombstones": { "a": "2026-12-25T02:00:00.000Z" }
        });

        let res = merge_vaults(
            &local.to_string(),
            &remote.to_string(),
            Some(&base.to_string()),
            Some("2026-12-25T04:00:00.000Z"),
        )
        .unwrap();

        assert_eq!(res.conflicts.len(), 2);
        let c_a = res.conflicts.iter().find(|c| c.id == "a").unwrap();
        assert_eq!(c_a.kind, ConflictKind::RemoteDeletedLocalModified);
        assert!(c_a.local.is_some() && c_a.remote.is_none());

        let c_b = res.conflicts.iter().find(|c| c.id == "b").unwrap();
        assert_eq!(c_b.kind, ConflictKind::LocalDeletedRemoteModified);
        assert!(c_b.local.is_none() && c_b.remote.is_some());

        // Resolve: for A choose remote (delete), for B choose remote (keep edited)
        let mut choices = HashMap::new();
        choices.insert("a".to_string(), "remote".to_string());
        choices.insert("b".to_string(), "remote".to_string());
        let applied = apply_merge_resolutions(
            &res.merged_json,
            &res.conflicts,
            &choices,
            Some("2026-12-25T04:10:00.000Z"),
        )
        .unwrap();

        let final_val: Value = serde_json::from_str(&applied.final_json).unwrap();
        let items = final_val["items"].as_array().unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0]["id"], "b");
        assert_eq!(items[0]["password"], "p_remote");
        let tombs = final_val["tombstones"].as_object().unwrap();
        assert!(tombs.contains_key("a"));
        assert!(!tombs.contains_key("b"));
    }

    #[test]
    fn two_way_fallback_when_base_is_null() {
        let local = json!({
            "items": [
                make_item("only_local", "L", "pl", "2026-12-25T01:00:00.000Z"),
                make_item("shared_same", "S", "ps", "2026-12-25T01:00:00.000Z"),
                make_item("shared_diff", "D", "p_loc", "2026-12-25T01:00:00.000Z")
            ],
            "folders": []
        });
        let remote = json!({
            "items": [
                make_item("only_remote", "R", "pr", "2026-12-25T02:00:00.000Z"),
                make_item("shared_same", "S", "ps", "2026-12-25T02:00:00.000Z"),
                make_item("shared_diff", "D", "p_rem", "2026-12-25T02:00:00.000Z")
            ],
            "folders": []
        });

        let res = merge_vaults(&local.to_string(), &remote.to_string(), None, None).unwrap();
        assert_eq!(res.conflicts.len(), 1);
        assert_eq!(res.conflicts[0].id, "shared_diff");
        assert_eq!(res.stats.auto_added_from_remote, 1);
        assert_eq!(res.stats.local_only_kept, 1);
    }

    #[test]
    fn legacy_timestamp_and_last_used_at_no_conflict() {
        assert!(parse_ts_ms("2026-12-25 04:03").is_some());
        assert!(parse_ts_ms("2026-12-25T04:03:00.123Z").is_some());
        assert!(parse_ts_ms("2026-12-25T12:03:00+08:00").is_some());
        assert_eq!(
            parse_ts_ms("2026-12-25 04:03"),
            parse_ts_ms("2026-12-25T04:03:00Z")
        );

        let mut loc = make_item("a", "GitHub", "same", "2026-12-25 04:00");
        loc["lastUsedAt"] = json!("2026-12-25T04:01:00.000Z");
        loc["ignoreSecurityWarning"] = json!(true);
        loc["mobileExtraField"] = json!("keep_me");

        let mut rem = make_item("a", "GitHub", "same", "2026-12-25T04:02:00.000Z");
        rem["lastUsedAt"] = json!("2026-12-25T04:05:00.000Z");
        rem["ignoreSecurityWarning"] = json!(true);
        rem["mobileExtraField"] = json!("keep_me");

        let res = merge_vaults(
            &json!({ "items": [loc], "folders": [] }).to_string(),
            &json!({ "items": [rem], "folders": [] }).to_string(),
            None,
            Some("2026-12-25T04:10:00.000Z"),
        )
        .unwrap();

        assert!(res.conflicts.is_empty());
        let merged: Value = serde_json::from_str(&res.merged_json).unwrap();
        let item = &merged["items"][0];
        assert_eq!(item["lastUsedAt"], "2026-12-25T04:05:00.000Z");
        assert_eq!(item["updatedAt"], "2026-12-25T04:02:00.000Z");
        assert_eq!(item["mobileExtraField"], "keep_me");
        assert_eq!(item["ignoreSecurityWarning"], true);
    }

    #[test]
    fn rpc_merge_and_base_file_roundtrip() {
        let tmp = std::env::temp_dir().join(format!("sv_base_test_{}", rand::random::<u32>()));
        std::fs::create_dir_all(&tmp).unwrap();
        let dir_str = tmp.to_string_lossy().to_string();

        let save_r = crate::invoke_json_rpc(
            "save_vault_base_file",
            &json!({ "dataDir": dir_str, "ciphertextB64": "salt:base_ct" }).to_string(),
        );
        assert!(save_r.contains(r#""ok":true"#));
        let load_r = crate::invoke_json_rpc(
            "load_vault_base_file",
            &json!({ "dataDir": dir_str }).to_string(),
        );
        assert!(load_r.contains("salt:base_ct"));
        let clear_r = crate::invoke_json_rpc(
            "clear_vault_base_file",
            &json!({ "dataDir": dir_str }).to_string(),
        );
        assert!(clear_r.contains(r#""ok":true"#));
        assert_eq!(crate::load_vault_base_file(&tmp).unwrap(), "");

        // snake_case fallback in sv_invoke
        let merge_r = crate::invoke_json_rpc(
            "merge_vaults",
            &json!({
                "local_json": json!({ "items": [make_item("a", "A", "p1", "2026-12-25T01:00:00.000Z")], "folders": [] }).to_string(),
                "remote_json": json!({ "items": [make_item("b", "B", "p2", "2026-12-25T02:00:00.000Z")], "folders": [] }).to_string(),
            })
            .to_string(),
        );
        let parsed: Value = serde_json::from_str(&merge_r).unwrap();
        assert_eq!(parsed["ok"], true);
        assert_eq!(parsed["data"]["stats"]["autoAddedFromRemote"], 1);
        assert_eq!(parsed["data"]["stats"]["localOnlyKept"], 1);

        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn preserves_standalone_totps_and_unknown_root_keys() {
        let local = json!({
            "items": [],
            "folders": [],
            "autoLockTimeout": 10,
            "desktopMeta": { "v": 1 }
        });
        let remote = json!({
            "items": [],
            "folders": [],
            "autoLockTimeout": 5,
            "mobileFutureKey": "hello",
            "standaloneTotps": [
                { "id": "t1", "issuer": "GitHub", "secret": "GEZD GNBV", "updatedAt": "2026-12-25T01:00:00.000Z" }
            ]
        });

        let res = merge_vaults(&local.to_string(), &remote.to_string(), None, None).unwrap();
        let merged: Value = serde_json::from_str(&res.merged_json).unwrap();
        assert_eq!(merged["autoLockTimeout"], 10);
        assert_eq!(merged["desktopMeta"]["v"], 1);
        assert_eq!(merged["mobileFutureKey"], "hello");
        assert_eq!(merged["standaloneTotps"].as_array().unwrap().len(), 1);
        assert_eq!(merged["standaloneTotps"][0]["id"], "t1");
    }

    #[test]
    fn apply_resolutions_restores_folder_and_preserves_unknown_fields() {
        let base = json!({
            "items": [make_item("1", "Bank", "p0", "2026-12-25T00:00:00.000Z")],
            "folders": [{ "id": "f1", "name": "Finance", "icon": "folder" }]
        });
        let mut loc_item = make_item("1", "Bank Local", "p_loc", "2026-12-25T01:00:00.000Z");
        loc_item["folder"] = json!("默认");
        let mut rem_item = make_item("1", "Bank Remote", "p_rem", "2026-12-25T02:00:00.000Z");
        rem_item["folder"] = json!("Finance");
        rem_item["mobileOnlyBadge"] = json!("vip");

        let local = json!({ "items": [loc_item], "folders": [] });
        let remote = json!({
            "items": [rem_item],
            "folders": [{ "id": "f1", "name": "Finance", "icon": "folder" }]
        });

        let res = merge_vaults(
            &local.to_string(),
            &remote.to_string(),
            Some(&base.to_string()),
            None,
        )
        .unwrap();
        assert_eq!(res.conflicts.len(), 1);

        // 选 local 时仍保留 remote 独有的未知字段
        let mut choices_local = HashMap::new();
        choices_local.insert("1".to_string(), "local".to_string());
        let applied_loc =
            apply_merge_resolutions(&res.merged_json, &res.conflicts, &choices_local, None)
                .unwrap();
        let val_loc: Value = serde_json::from_str(&applied_loc.final_json).unwrap();
        assert_eq!(val_loc["items"][0]["mobileOnlyBadge"], "vip");

        // 选 remote 时自动补回 Finance 文件夹
        let mut choices_rem = HashMap::new();
        choices_rem.insert("1".to_string(), "remote".to_string());
        let applied_rem =
            apply_merge_resolutions(&res.merged_json, &res.conflicts, &choices_rem, None).unwrap();
        let val_rem: Value = serde_json::from_str(&applied_rem.final_json).unwrap();
        assert!(val_rem["folders"]
            .as_array()
            .unwrap()
            .iter()
            .any(|f| f["name"] == "Finance"));
    }
}
