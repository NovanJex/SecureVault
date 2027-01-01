// useSecurityAudit — 安全审计 Hook
// 基于密码强度 / 复用检测 / 已知泄露特征进行本地诊断

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import type { VaultItem } from "../types";

export interface SecurityAuditResult {
  totalCount: number;
  weakCount: number;
  reusedCount: number;
  compromisedCount: number;
  ignoredCount: number;
  /** 超过 365 天未更新的条目数（v1.8.0） */
  oldCount: number;
  passMap: Record<string, number>;
}

export interface UseSecurityAuditReturn {
  isAuditScanning: boolean;
  hasAuditScanned: boolean;
  handleStartAudit: () => void;
  auditResult: SecurityAuditResult;
  getStrength: (password: string) => "weak" | "medium" | "strong";
}

/** 计算单条密码强度（兼顾字符多样性、长助记词短语与低熵重复字符惩罚） */
export function calculateStrength(password: string): "weak" | "medium" | "strong" {
  if (!password || password.length < 8) return "weak";

  const uniqueChars = new Set(password).size;
  // 极低多样性（如 "aaaaaaaaaaaa1A"）直接降级为弱密码
  if (uniqueChars < 5) return "weak";

  let score = 0;
  if (/[a-z]/.test(password)) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  // 长助记词短语（≥20 位且独立字符 ≥8）同样视为强密码
  if (password.length >= 20 && uniqueChars >= 8) return "strong";
  if (password.length >= 14 && score >= 3 && uniqueChars >= 7) return "strong";
  if (password.length >= 10 && score >= 2) return "medium";
  return "weak";
}

/** 已知高风险弱/泄露密码特征（本地离线碰撞检测，小写匹配） */
export const KNOWN_COMPROMISED = new Set([
  "123456", "123456789", "12345678", "12345", "1234567", "1234567890", "1234", "123123",
  "111111", "000000", "666666", "888888", "88888888", "654321", "987654321", "5201314",
  "password", "password1", "password123", "passw0rd", "p@ssw0rd", "p@ssword", "passwd",
  "qwerty", "qwerty123", "qwertyuiop", "qwert", "qwe123", "qweasd", "asdfgh", "asdfghjkl",
  "zxcvbnm", "1q2w3e4r", "1qaz2wsx", "1q2w3e", "zaq12wsx", "qazwsx", "abc123", "abcd1234",
  "admin", "admin123", "admin1234", "administrator", "root", "root123", "toor", "guest",
  "test", "test123", "test1234", "demo", "user", "default", "changeme", "welcome", "welcome1",
  "letmein", "monkey", "dragon", "baseball", "football", "shadow", "master", "superman",
  "batman", "trustno1", "sunshine", "princess", "iloveyou", "starwars", "pokemon", "charlie",
  "michael", "ashley", "jessica", "jennifer", "daniel", "matthew", "andrew", "joshua",
  "login", "secret", "access", "service", "system", "oracle", "postgres", "mysql", "redis",
  "qwerty1", "a123456", "a12345678", "aa123456", "abc123456", "123456a", "12345678a",
  "1234qwer", "qwer1234", "asdf1234", "zxcv1234", "woaini", "woaini123", "woaini1314",
  "aini1314", "1314520", "520520", "112233", "121212", "7777777", "999999", "00000000",
  "11111111", "222222", "333333", "444444", "555555", "777777", "123321", "1234560",
  "123456789a", "password!", "admin@123", "p@ssword1", "pass1234", "pass123", "1234abcd",
  "abcd123", "qwerty12", "1q2w3e4r5t", "123qwe", "qwe123456", "qazwsxedc", "iloveyou1",
]);

/** 解析 UTC updatedAt 字符串（兼容 "YYYY-MM-DD HH:mm" 与 ISO 格式） */
export function parseUpdatedAtMs(updatedAt?: string): number {
  if (!updatedAt) return NaN;
  const trimmed = updatedAt.trim();
  if (!trimmed) return NaN;
  const iso = trimmed.includes("T")
    ? (/[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed) ? trimmed : `${trimmed}Z`)
    : `${trimmed.replace(" ", "T")}Z`;
  return new Date(iso).getTime();
}

export function useSecurityAudit(items: VaultItem[]): UseSecurityAuditReturn {
  const [isAuditScanning, setIsAuditScanning] = useState(false);
  const [hasAuditScanned, setHasAuditScanned] = useState(false);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
    };
  }, []);

  const handleStartAudit = useCallback(() => {
    if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
    setIsAuditScanning(true);
    scanTimerRef.current = setTimeout(() => {
      setIsAuditScanning(false);
      setHasAuditScanned(true);
      scanTimerRef.current = null;
    }, 800);
  }, []);

  /** 审计结果（即时计算，O(n)） */
  const auditResult = useMemo<SecurityAuditResult>(() => {
    const totalCount = items.length;
    const passMap: Record<string, number> = Object.create(null);

    let weakCount = 0;
    let compromisedCount = 0;

    for (const item of items) {
      if (!item.password || item.ignoreSecurityWarning) continue;

      // 密码复用统计
      passMap[item.password] = (passMap[item.password] || 0) + 1;

      // 弱密码检测
      if (calculateStrength(item.password) === "weak") weakCount++;

      // 已知泄露特征检测
      if (KNOWN_COMPROMISED.has(item.password.toLowerCase())) compromisedCount++;
    }

    // 复用计数（出现次数 > 1 的密码所涉及的条目数）
    const reusedCount = items.filter(
      item => item.password && passMap[item.password] > 1 && !item.ignoreSecurityWarning
    ).length;

    const ignoredCount = items.filter(item => item.ignoreSecurityWarning).length;

    // 密码老化：有密码且未忽略警告、超过 365 天未更新
    const now = Date.now();
    const OLD_MS = 365 * 24 * 60 * 60 * 1000;
    const oldCount = items.filter((i) => {
      if (!i.password || i.ignoreSecurityWarning || !i.updatedAt) return false;
      const ts = parseUpdatedAtMs(i.updatedAt);
      return Number.isFinite(ts) && now - ts > OLD_MS;
    }).length;

    return { totalCount, weakCount, reusedCount, compromisedCount, ignoredCount, oldCount, passMap };
  }, [items]);

  return {
    isAuditScanning,
    hasAuditScanned,
    handleStartAudit,
    auditResult,
    getStrength: calculateStrength,
  };
}
